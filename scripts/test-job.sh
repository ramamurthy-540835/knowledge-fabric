#!/bin/bash

set -e

# Color codes
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Load environment
if [ -f .env ]; then
    export $(cat .env | xargs)
else
    echo "Error: .env file not found"
    exit 1
fi

JOB_FILE="/tmp/ekf-job-id.txt"
LOG_FILE="/tmp/ekf-test-$(date +%s).log"
MONITOR_FILE="/tmp/ekf-monitor-$(date +%s).log"
HEALTH_FILE="/tmp/ekf-health-$(date +%s).log"

STAGES=("QUEUED" "PLANNING" "CODING" "REVIEWING" "DECISION" "COMPLETE")
STAGE_START_TIME=""

# Helper function
log() {
    echo -e "${BLUE}[$(date '+%H:%M:%S')]${NC} $1" | tee -a $LOG_FILE
}

success() {
    echo -e "${GREEN}✓${NC} $1" | tee -a $LOG_FILE
}

warn() {
    echo -e "${YELLOW}!${NC} $1" | tee -a $LOG_FILE
}

error() {
    echo -e "${RED}✗${NC} $1" | tee -a $LOG_FILE
}

elapsed_time() {
    local start=$1
    local now=$(date +%s)
    local diff=$((now - start))
    local hours=$((diff / 3600))
    local mins=$(((diff % 3600) / 60))
    local secs=$((diff % 60))
    printf "%02d:%02d:%02d" $hours $mins $secs
}

# Capture system health
capture_health() {
    {
        echo "=== System Health Check @ $(date) ==="
        echo ""
        echo "=== Local VM (VM-27) ==="
        free -h
        df -h | grep -E "Filesystem|agent_workspace|/$"
        echo ""
        echo "=== Remote VMs Health ==="

        # Check Coder VM (VM-25)
        echo "Coder VM (10.100.15.25):"
        curl -s http://10.100.15.25:11434/api/tags > /dev/null 2>&1 && echo "  Ollama: ✓ UP" || echo "  Ollama: ✗ DOWN"

        # Check Thinker VM (VM-27)
        echo "Thinker VM (10.100.15.27):"
        curl -s http://10.100.15.27:11434/api/tags > /dev/null 2>&1 && echo "  Ollama: ✓ UP" || echo "  Ollama: ✗ DOWN"

        # Check Reviewer VM (VM-31)
        echo "Reviewer VM (10.100.15.31):"
        curl -s http://10.100.15.31:11434/api/tags > /dev/null 2>&1 && echo "  Ollama: ✓ UP" || echo "  Ollama: ✗ DOWN"

        echo ""
    } >> $HEALTH_FILE
}

# Monitor job and system stats
monitor_loop() {
    local job_id=$1
    local timeout=$2
    local elapsed=0
    local last_stage=""
    local stage_times=""
    local start_time=$(date +%s)

    log "Starting job monitoring (timeout: ${timeout}s)..."
    capture_health

    while [ $elapsed -lt $timeout ]; do
        JOB=$(curl -s http://localhost:8000/api/jobs/$job_id 2>/dev/null || echo "{}")
        STATUS=$(echo $JOB | jq -r '.status // "unknown"')
        STAGE=$(echo $JOB | jq -r '.current_stage // "unknown"')
        ERROR=$(echo $JOB | jq -r '.error // "none"')

        ELAPSED_STR=$(elapsed_time $start_time)

        # Log stage changes
        if [ "$STAGE" != "$last_stage" ] && [ "$STAGE" != "unknown" ]; then
            if [ ! -z "$last_stage" ]; then
                STAGE_ELAPSED=$(elapsed_time $STAGE_START_TIME)
                warn "Stage $last_stage completed in $STAGE_ELAPSED"
                stage_times="$stage_times\n$last_stage: $STAGE_ELAPSED"
            fi
            log "Entering stage: $STAGE"
            STAGE_START_TIME=$(date +%s)
            last_stage=$STAGE
        fi

        # Check for long-running stages
        if [ ! -z "$STAGE_START_TIME" ] && [ "$STAGE" != "unknown" ]; then
            STAGE_DURATION=$(($(date +%s) - STAGE_START_TIME))
            if [ $STAGE_DURATION -gt 120 ] && [ $((STAGE_DURATION % 30)) -eq 0 ]; then
                STAGE_TIME=$(elapsed_time $STAGE_START_TIME)
                warn "Stage $STAGE has been running for $STAGE_TIME (may be slow)"
            fi
        fi

        # Print progress line
        printf "\r${BLUE}[%s]${NC} Status: %-12s Stage: %-10s" "$ELAPSED_STR" "$STATUS" "$STAGE"

        # Log to file
        echo "[$ELAPSED_STR] $STATUS | $STAGE | Error: $ERROR" >> $MONITOR_FILE

        # Check completion
        if [ "$STATUS" = "COMPLETE" ]; then
            echo ""
            success "Job completed in $ELAPSED_STR"

            if [ ! -z "$last_stage" ]; then
                FINAL_STAGE_TIME=$(elapsed_time $STAGE_START_TIME)
                stage_times="$stage_times\n$last_stage: $FINAL_STAGE_TIME"
            fi

            log "Stage breakdown:"
            echo -e "$stage_times" | column -t

            return 0
        fi

        if [ "$STATUS" = "FAILED" ]; then
            echo ""
            error "Job failed after $ELAPSED_STR"
            error "Error: $ERROR"
            echo $JOB | jq . >> $LOG_FILE
            return 1
        fi

        sleep 5
        elapsed=$((elapsed + 5))
    done

    echo ""
    error "Timeout after $ELAPSED_STR"
    return 1
}

# Main workflow
main() {
    log "=== Knowledge Fabric Job Test ==="
    log "Log file: $LOG_FILE"
    log "Monitor file: $MONITOR_FILE"
    log "Health file: $HEALTH_FILE"
    echo ""

    # Step 1: Create job
    log "Creating job..."
    RESPONSE=$(curl -s -X POST http://localhost:8000/api/jobs \
      -H "Content-Type: application/json" \
      -d '{
        "title": "Build FastAPI Hello World",
        "description": "Write a simple FastAPI endpoint that returns hello world as JSON. Include proper error handling and startup validation."
      }')

    JOB_ID=$(echo $RESPONSE | jq -r '.job_id')
    echo $JOB_ID > $JOB_FILE

    if [ -z "$JOB_ID" ] || [ "$JOB_ID" = "null" ]; then
        error "Failed to create job"
        cat $LOG_FILE
        exit 1
    fi

    success "Job created: $JOB_ID"
    log "Job ID saved to: $JOB_FILE"
    echo ""

    # Step 2: Monitor job
    monitor_loop $JOB_ID 600
    MONITOR_STATUS=$?

    echo ""

    # Step 3: Display final job details
    log "Final Job Status:"
    JOB=$(curl -s http://localhost:8000/api/jobs/$JOB_ID)
    echo $JOB | jq '{
      job_id: .job_id,
      status: .status,
      current_stage: .current_stage,
      created_at: .created_at,
      title: .title
    }' | tee -a $LOG_FILE

    echo ""

    # Step 4: Display artifacts
    log "Artifacts Generated:"
    echo $JOB | jq -r '.artifacts | to_entries[] | select(.value != null) | "  \(.key): \(.value)"' | tee -a $LOG_FILE

    echo ""

    # Step 5: Download artifacts
    log "Downloading artifacts..."

    PLAN_PATH=$(echo $JOB | jq -r '.artifacts.plan // empty')
    if [ ! -z "$PLAN_PATH" ]; then
        curl -s http://localhost:8000/api/jobs/$JOB_ID/artifact/plan | jq -r '.content' > /tmp/ekf-job-plan.md
        success "Plan saved: /tmp/ekf-job-plan.md ($(wc -l < /tmp/ekf-job-plan.md) lines)"
    fi

    CODE_PATH=$(echo $JOB | jq -r '.artifacts.code // empty')
    if [ ! -z "$CODE_PATH" ]; then
        curl -s http://localhost:8000/api/jobs/$JOB_ID/artifact/code | jq -r '.content' > /tmp/ekf-job-code.py
        success "Code saved: /tmp/ekf-job-code.py ($(wc -l < /tmp/ekf-job-code.py) lines)"
    fi

    REVIEW_PATH=$(echo $JOB | jq -r '.artifacts.review // empty')
    if [ ! -z "$REVIEW_PATH" ]; then
        curl -s http://localhost:8000/api/jobs/$JOB_ID/artifact/review | jq -r '.content' > /tmp/ekf-job-review.md
        success "Review saved: /tmp/ekf-job-review.md ($(wc -l < /tmp/ekf-job-review.md) lines)"
    fi

    VERDICT_PATH=$(echo $JOB | jq -r '.artifacts.verdict // empty')
    if [ ! -z "$VERDICT_PATH" ]; then
        curl -s http://localhost:8000/api/jobs/$JOB_ID/artifact/verdict | jq -r '.content' > /tmp/ekf-job-verdict.md
        success "Verdict saved: /tmp/ekf-job-verdict.md ($(wc -l < /tmp/ekf-job-verdict.md) lines)"
    fi

    echo ""

    # Step 6: Summary
    log "Test Complete!"
    echo ""
    echo "=== Files ==="
    echo "  Job ID:      $(cat $JOB_FILE)"
    echo "  Test log:    $LOG_FILE"
    echo "  Monitor:     $MONITOR_FILE"
    echo "  Health:      $HEALTH_FILE"
    echo ""
    echo "=== Artifacts ==="
    echo "  Plan:        /tmp/ekf-job-plan.md"
    echo "  Code:        /tmp/ekf-job-code.py"
    echo "  Review:      /tmp/ekf-job-review.md"
    echo "  Verdict:     /tmp/ekf-job-verdict.md"
    echo ""
    echo "=== View ==="
    echo "  cat $LOG_FILE"
    echo "  tail -f $MONITOR_FILE"
    echo ""

    return $MONITOR_STATUS
}

main
