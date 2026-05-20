#!/bin/bash

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Directories
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
METRICS_DIR="/tmp/ekf-metrics"
mkdir -p "$METRICS_DIR"

# Timestamp for this test run
TEST_RUN_ID=$(date +%Y%m%d_%H%M%S)
TEST_LOG="$METRICS_DIR/test_run_${TEST_RUN_ID}.log"
METRICS_LOG="$METRICS_DIR/metrics_${TEST_RUN_ID}.log"

# Log function
log() {
    local msg="$1"
    echo -e "${BLUE}[$(date '+%H:%M:%S')]${NC} $msg" | tee -a "$TEST_LOG"
}

log_section() {
    echo "" | tee -a "$TEST_LOG"
    echo -e "${YELLOW}═══════════════════════════════════════${NC}" | tee -a "$TEST_LOG"
    echo -e "${YELLOW}▶ $1${NC}" | tee -a "$TEST_LOG"
    echo -e "${YELLOW}═══════════════════════════════════════${NC}" | tee -a "$TEST_LOG"
}

log_success() {
    echo -e "${GREEN}✓${NC} $1" | tee -a "$TEST_LOG"
}

log_error() {
    echo -e "${RED}✗${NC} $1" | tee -a "$TEST_LOG"
}

# Metrics capture function
capture_metrics() {
    local label="$1"
    local job_id="$2"

    {
        echo "=== $label @ $(date '+%Y-%m-%d %H:%M:%S') ==="
        echo "Job ID: $job_id"
        echo ""
        echo "Memory:"
        free -h | head -2
        echo ""
        echo "CPU Load:"
        uptime
        echo ""
        echo "Disk:"
        df -h | grep -E "agent_workspace|/$" | head -1
        echo ""
    } >> "$METRICS_LOG"
}

# ============ VALIDATION REPORT ============
log_section "SYSTEM VALIDATION & MODEL STATUS"

{
    echo "Knowledge Fabric System Validation Report"
    echo "Generated: $(date '+%Y-%m-%d %H:%M:%S')"
    echo "Test Run ID: $TEST_RUN_ID"
    echo ""
    echo "=== CPU-Only GGUF Model Stack ==="
    echo ""
    printf "%-20s %-15s %-20s %-12s %-10s\n" "Role" "VM" "Model" "Size" "Quant"
    printf "%-20s %-15s %-20s %-12s %-10s\n" "----" "----" "-----" "----" "-----"
    printf "%-20s %-15s %-20s %-12s %-10s\n" "Thinker" "VM-27 (10.100.15.27)" "qwen2.5:3b" "1.9 GB" "Q4_K_M"
    printf "%-20s %-15s %-20s %-12s %-10s\n" "Coder" "VM-25 (10.100.15.25)" "qwen2.5-coder:3b" "1.9 GB" "Q4_K_M"
    printf "%-20s %-15s %-20s %-12s %-10s\n" "Reviewer" "VM-31 (10.100.15.31)" "qwen2.5:1.5b" "986 MB" "Q4_K_M"
    echo ""
} | tee -a "$TEST_LOG" "$METRICS_LOG"

log "Checking Ollama VMs..."
check_vm() {
    local ip="$1"
    local label="$2"
    if curl -s "http://$ip:11434/api/tags" > /dev/null 2>&1; then
        log_success "$label is responding"
    else
        log_error "$label is NOT responding"
        return 1
    fi
}

check_vm "10.100.15.27" "Thinker (VM-27)"
check_vm "10.100.15.25" "Coder (VM-25)"
check_vm "10.100.15.31" "Reviewer (VM-31)" || exit 1

# ============ SYSTEM METRICS BASELINE ============
log_section "BASELINE SYSTEM METRICS"
capture_metrics "BEFORE TEST" "N/A"

# ============ START SERVICES ============
log_section "STARTING BACKEND SERVICES"

if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
    log_success "FastAPI already running"
else
    log "Starting FastAPI..."
    cd "$PROJECT_ROOT"
    source venv/bin/activate 2>/dev/null || (python3 -m venv venv && source venv/bin/activate)
    cd backend
    python main.py > /tmp/fastapi.log 2>&1 &
    FASTAPI_PID=$!
    echo $FASTAPI_PID > /tmp/fastapi.pid

    for i in {1..30}; do
        if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
            log_success "FastAPI started (PID: $FASTAPI_PID)"
            break
        fi
        sleep 1
    done
fi

cd "$PROJECT_ROOT"

# ============ CREATE & MONITOR JOB ============
log_section "CREATING TEST JOB"

# Job definition
JOB_TITLE="Fibonacci Memoization - Test $(date +%s)"
JOB_DESC="Write a Python function to calculate fibonacci numbers with memoization. Include unit tests."

log "Title: $JOB_TITLE"
log "Description: $JOB_DESC"

# Create job
JOB_RESPONSE=$(curl -s -X POST http://localhost:8000/api/jobs \
    -H "Content-Type: application/json" \
    -d "{
        \"title\": \"$JOB_TITLE\",
        \"description\": \"$JOB_DESC\"
    }")

JOB_ID=$(echo "$JOB_RESPONSE" | jq -r '.job_id')

if [ -z "$JOB_ID" ] || [ "$JOB_ID" = "null" ]; then
    log_error "Failed to create job"
    exit 1
fi

log_success "Job created: $JOB_ID"
capture_metrics "JOB_CREATED" "$JOB_ID"

# ============ MONITOR JOB ============
log_section "MONITORING JOB $JOB_ID"

{
    echo ""
    echo "=== Job Execution Timeline ==="
    echo "Job ID: $JOB_ID"
    echo "Title: $JOB_TITLE"
    echo "Created: $(date '+%Y-%m-%d %H:%M:%S')"
    echo ""
} >> "$METRICS_LOG"

TIMEOUT=900
ELAPSED=0
LAST_STAGE=""
STAGE_START_TIME=$(date +%s)
OVERALL_START=$(date +%s)

while [ $ELAPSED -lt $TIMEOUT ]; do
    JOB=$(curl -s http://localhost:8000/api/jobs/$JOB_ID)
    STATUS=$(echo "$JOB" | jq -r '.status // "unknown"')
    STAGE=$(echo "$JOB" | jq -r '.current_stage // "unknown"')
    ERROR=$(echo "$JOB" | jq -r '.error // "none"')

    ELAPSED=$(($(date +%s) - OVERALL_START))
    ELAPSED_STR=$(printf "%02d:%02d:%02d" $((ELAPSED/3600)) $(((ELAPSED%3600)/60)) $((ELAPSED%60)))

    # Log stage changes
    if [ "$STAGE" != "$LAST_STAGE" ] && [ "$STAGE" != "unknown" ]; then
        if [ ! -z "$LAST_STAGE" ] && [ "$LAST_STAGE" != "QUEUED" ]; then
            STAGE_ELAPSED=$(($(date +%s) - STAGE_START_TIME))
            STAGE_TIME=$(printf "%02d:%02d:%02d" $((STAGE_ELAPSED/3600)) $(((STAGE_ELAPSED%3600)/60)) $((STAGE_ELAPSED%60)))
            log "✓ Stage $LAST_STAGE completed in $STAGE_TIME"

            {
                echo "Stage: $LAST_STAGE"
                echo "Duration: $STAGE_TIME"
                echo "Completed: $(date '+%H:%M:%S')"
                echo ""
            } >> "$METRICS_LOG"
        fi

        log "▶ Entering stage: $STAGE"
        STAGE_START_TIME=$(date +%s)
        LAST_STAGE=$STAGE

        capture_metrics "STAGE_$STAGE" "$JOB_ID"
    fi

    # Progress indicator
    printf "\r${BLUE}[${ELAPSED_STR}]${NC} Status: %-12s Stage: %-12s" "$STATUS" "$STAGE"

    # Check completion
    if [ "$STATUS" = "COMPLETE" ]; then
        echo ""
        log_success "Job completed in $ELAPSED_STR"

        if [ ! -z "$LAST_STAGE" ]; then
            FINAL_STAGE_ELAPSED=$(($(date +%s) - STAGE_START_TIME))
            FINAL_STAGE_TIME=$(printf "%02d:%02d:%02d" $((FINAL_STAGE_ELAPSED/3600)) $(((FINAL_STAGE_ELAPSED%3600)/60)) $((FINAL_STAGE_ELAPSED%60)))

            {
                echo "Stage: $LAST_STAGE"
                echo "Duration: $FINAL_STAGE_TIME"
                echo "Completed: $(date '+%H:%M:%S')"
                echo ""
                echo "=== OVERALL EXECUTION TIME ==="
                echo "Total Duration: $ELAPSED_STR"
            } >> "$METRICS_LOG"
        fi

        capture_metrics "JOB_COMPLETE" "$JOB_ID"
        break
    fi

    if [ "$STATUS" = "FAILED" ]; then
        echo ""
        log_error "Job failed: $ERROR"

        {
            echo "Status: FAILED"
            echo "Error: $ERROR"
            echo "Failed at: $(date '+%H:%M:%S')"
        } >> "$METRICS_LOG"

        capture_metrics "JOB_FAILED" "$JOB_ID"
        exit 1
    fi

    sleep 5
done

# ============ DOWNLOAD ARTIFACTS ============
log_section "DOWNLOADING ARTIFACTS"

ARTIFACTS_DIR="$METRICS_DIR/artifacts_${JOB_ID:0:8}"
mkdir -p "$ARTIFACTS_DIR"

for artifact_type in plan code review verdict; do
    response=$(curl -s http://localhost:8000/api/jobs/$JOB_ID/artifact/$artifact_type)
    content=$(echo "$response" | jq -r '.content // empty')

    if [ ! -z "$content" ]; then
        filename="$ARTIFACTS_DIR/${artifact_type}.txt"
        echo "$content" > "$filename"
        lines=$(wc -l < "$filename")
        log_success "Downloaded $artifact_type ($lines lines) → $filename"
    fi
done

# ============ FINAL REPORT ============
log_section "TEST COMPLETE - FINAL REPORT"

{
    echo ""
    echo "=== FINAL STATUS ==="
    echo "Job ID: $JOB_ID"
    echo "Status: COMPLETE"
    echo "Total Time: $ELAPSED_STR"
    echo "Artifacts Directory: $ARTIFACTS_DIR"
    echo ""
    echo "=== LOGS ==="
    echo "Test Log: $TEST_LOG"
    echo "Metrics Log: $METRICS_LOG"
} | tee -a "$TEST_LOG" "$METRICS_LOG"

log_success "All tests complete!"
echo ""
echo "Next run:"
echo "  tail -f $METRICS_LOG"
echo "  cat $TEST_LOG"
echo ""
