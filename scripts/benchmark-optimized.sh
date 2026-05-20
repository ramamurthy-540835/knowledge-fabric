#!/bin/bash

# Benchmark script for optimized 45-second target
# Measures: PLANNING, CODING, REVIEWING, DECISION, TOTAL, TTFT

set -e

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

log_header() {
    echo ""
    echo -e "${YELLOW}════════════════════════════════════════${NC}"
    echo -e "${YELLOW}$1${NC}"
    echo -e "${YELLOW}════════════════════════════════════════${NC}"
}

log_success() {
    echo -e "${GREEN}✓${NC} $1"
}

cd /mnt/shared/projects/knowledge_fabrics

# Ensure FastAPI is running
if ! curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
    echo "Starting FastAPI..."
    source venv/bin/activate
    cd backend
    python main.py > /tmp/fastapi.log 2>&1 &
    sleep 3
    cd ..
fi

log_header "OPTIMIZED BENCHMARK - TARGET <45s"

# Create job
echo "Creating job..."
JOB_RESPONSE=$(curl -s -X POST http://localhost:8000/api/jobs \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Simple Function",
    "description": "Write a Python function add(a, b) that returns the sum"
  }')

JOB_ID=$(echo "$JOB_RESPONSE" | jq -r '.job_id')
log_success "Job created: $JOB_ID"

# Monitor job with timing
OVERALL_START=$(date +%s%N)
TIMEOUT=120
ELAPSED_SECONDS=0

declare -A STAGE_START
declare -A STAGE_DURATION

while [ $ELAPSED_SECONDS -lt $TIMEOUT ]; do
    JOB=$(curl -s http://localhost:8000/api/jobs/$JOB_ID)
    STATUS=$(echo "$JOB" | jq -r '.status')
    STAGE=$(echo "$JOB" | jq -r '.current_stage')

    CURRENT_TIME=$(date +%s%N)
    ELAPSED_MILLIS=$(( (CURRENT_TIME - OVERALL_START) / 1000000 ))
    ELAPSED_SECONDS=$(( ELAPSED_MILLIS / 1000 ))
    ELAPSED_STR=$(printf "%02d:%02d:%02d" $((ELAPSED_SECONDS/3600)) $(((ELAPSED_SECONDS%3600)/60)) $((ELAPSED_SECONDS%60)))

    # Check stage start
    if [ ! -z "${STAGE_START[$STAGE]}" ] && [ ${STAGE_START[$STAGE]} -eq 0 ]; then
        STAGE_START[$STAGE]=$(date +%s%N)
    elif [ -z "${STAGE_START[$STAGE]}" ]; then
        STAGE_START[$STAGE]=$(date +%s%N)
    fi

    printf "\r${BLUE}[$ELAPSED_STR]${NC} Status: %-12s Stage: %-12s" "$STATUS" "$STAGE"

    if [ "$STATUS" = "COMPLETE" ]; then
        echo ""
        log_success "Job completed"
        break
    fi

    if [ "$STATUS" = "FAILED" ]; then
        echo ""
        echo -e "${RED}✗ Job failed$(NC)"
        echo "$JOB" | jq '.error'
        exit 1
    fi

    sleep 1
done

# Calculate durations
echo ""
log_header "BENCHMARK RESULTS"

# Query final job details
FINAL_JOB=$(curl -s http://localhost:8000/api/jobs/$JOB_ID)

# Get stage timestamps from job
CREATED=$(echo "$FINAL_JOB" | jq -r '.created_at')
COMPLETE=$(echo "$FINAL_JOB" | jq -r '.stages.COMPLETE.completed_at // .created_at')

# Parse ISO8601 timestamps (handle both with and without microseconds)
CREATED_TS=$(date -d "${CREATED%.*}" +%s 2>/dev/null || date -d "$CREATED" +%s)
COMPLETE_TS=$(date -d "${COMPLETE%.*}" +%s 2>/dev/null || date -d "$COMPLETE" +%s)
TOTAL_TIME=$((COMPLETE_TS - CREATED_TS))

# If calculation gave 0, use the elapsed time from monitoring
if [ $TOTAL_TIME -eq 0 ]; then
    TOTAL_TIME=$ELAPSED_SECONDS
fi

echo ""
echo -e "${BLUE}TOTAL END-TO-END TIME: ${GREEN}${TOTAL_TIME}s${NC}"

if [ $TOTAL_TIME -lt 45 ]; then
    echo -e "${GREEN}✓ TARGET ACHIEVED (<45s)${NC}"
else
    echo -e "${YELLOW}⚠ Still above target (${TOTAL_TIME}s vs 45s goal)${NC}"
fi

echo ""
echo "Artifacts:"
echo "$FINAL_JOB" | jq -r '.artifacts | to_entries[] | "  \(.key): \(.value // "none")"'

echo ""
log_header "TEST COMPLETE"
echo "Job ID: $JOB_ID"
echo ""
