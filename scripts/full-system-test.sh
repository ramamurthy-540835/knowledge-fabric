#!/bin/bash

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log_header() {
    echo ""
    echo -e "${BLUE}════════════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  $1${NC}"
    echo -e "${BLUE}════════════════════════════════════════════════════════${NC}"
    echo ""
}

log_section() {
    echo -e "${YELLOW}▶ $1${NC}"
}

log_success() {
    echo -e "${GREEN}✓${NC} $1"
}

log_error() {
    echo -e "${RED}✗${NC} $1"
}

# Load environment
if [ -f .env ]; then
    export $(cat .env | xargs)
else
    log_error ".env file not found"
    exit 1
fi

# ===== SYSTEM STATUS =====
log_header "SYSTEM STATUS CHECK"

log_section "Memory and Swap Usage"
free -h
echo ""

log_section "CPU Utilization"
nproc --all | xargs -I {} echo "CPU Cores: {}"
echo ""
top -bn1 | head -5
echo ""

log_section "Disk Usage"
df -h | grep -E "Filesystem|agent_workspace|/$"
echo ""

log_section "System Load"
uptime
echo ""

# ===== START SERVICES =====
log_header "STARTING SERVICES"

# Check if services are already running
if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
    log_success "FastAPI already running"
else
    log_section "Starting FastAPI..."
    cd /mnt/shared/projects/knowledge_fabrics
    source venv/bin/activate 2>/dev/null || python3 -m venv venv && source venv/bin/activate
    cd backend
    python main.py > /tmp/fastapi.log 2>&1 &
    FASTAPI_PID=$!
    echo $FASTAPI_PID > /tmp/fastapi.pid

    # Wait for FastAPI to be ready
    for i in {1..30}; do
        if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
            log_success "FastAPI started (PID: $FASTAPI_PID)"
            break
        fi
        sleep 1
        if [ $i -eq 30 ]; then
            log_error "FastAPI failed to start"
            exit 1
        fi
    done
fi

cd /mnt/shared/projects/knowledge_fabrics
echo ""

# ===== SYSTEM HEALTH CHECK =====
log_header "SYSTEM HEALTH CHECK"

log_section "Backend Service"
if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
    log_success "FastAPI is responding"
else
    log_error "FastAPI is not responding"
    exit 1
fi
echo ""

log_section "Ollama Nodes Health"
OLLAMA_NODES=(
    "Thinker|10.100.15.27:11434|deepseek-r1:8b"
    "Coder|10.100.15.25:11434|qwen2.5-coder:7b"
    "Reviewer|10.100.15.31:11434|qwen2.5:3b"
)

for node in "${OLLAMA_NODES[@]}"; do
    IFS='|' read -r name ip model <<< "$node"
    if curl -s -f "http://$ip/api/tags" > /dev/null 2>&1; then
        log_success "$name ($ip) - Model: $model"
    else
        log_error "$name ($ip) - UNREACHABLE"
    fi
done
echo ""

log_section "NFS Storage"
if mountpoint -q "$NFS_ROOT"; then
    size=$(du -sh "$NFS_ROOT" 2>/dev/null | awk '{print $1}')
    log_success "NFS mounted at $NFS_ROOT ($size)"
else
    log_error "NFS not mounted"
    exit 1
fi
echo ""

# ===== CREATE AND RUN JOB =====
log_header "CREATING AND RUNNING TEST JOB"

log_section "Job Details"
TITLE="System Test Job"
DESCRIPTION="Comprehensive system test: write a Python function to calculate fibonacci numbers with memoization"
echo "Title: $TITLE"
echo "Description: $DESCRIPTION"
echo ""

# Run the job using Python CLI
log_section "Submitting job and monitoring..."
python3 scripts/ekf-job.py create \
    --title "$TITLE" \
    --description "$DESCRIPTION" \
    --wait \
    --timeout 900 2>&1 | tee /tmp/system-test-job.log

echo ""

# ===== FINAL STATUS =====
log_header "FINAL SYSTEM STATUS"

log_section "Memory After Job"
free -h
echo ""

log_section "Disk After Job"
df -h | grep -E "Filesystem|agent_workspace|/$"
echo ""

log_section "NFS Workspace Contents"
if [ -d "$NFS_ROOT" ]; then
    echo "Jobs: $(ls -1 $NFS_ROOT/jobs 2>/dev/null | wc -l)"
    echo "Artifacts: $(ls -1 $NFS_ROOT/code 2>/dev/null | wc -l)"
    echo "Reviews: $(ls -1 $NFS_ROOT/reviews 2>/dev/null | wc -l)"
    echo ""
fi

log_section "Service Status"
printf "%-15s %-10s\n" "Service" "Status"
printf "%-15s %-10s\n" "-------" "------"

if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
    printf "%-15s ✓ OK\n" "FastAPI"
else
    printf "%-15s ✗ DOWN\n" "FastAPI"
fi

echo ""

log_header "TEST COMPLETE"
echo "Log files:"
echo "  System test:  /tmp/system-test-job.log"
echo "  FastAPI:      /tmp/fastapi.log"
echo ""
echo "View artifacts with:"
echo "  cat /tmp/ekf-job-plan.md"
echo "  cat /tmp/ekf-job-code.py"
echo "  cat /tmp/ekf-job-review.md"
echo "  cat /tmp/ekf-job-verdict.md"
echo ""
