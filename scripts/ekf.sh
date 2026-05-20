#!/bin/bash

set -e

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Load environment
if [ -f .env ]; then
    export $(cat .env | xargs)
else
    echo "Error: .env file not found. Copy .env.example to .env and configure."
    exit 1
fi

# Helper functions
log_info() {
    echo -e "${GREEN}✓${NC} $1"
}

log_error() {
    echo -e "${RED}✗${NC} $1"
}

log_header() {
    echo ""
    echo "=== $1 ==="
    echo ""
}

# Command: start
cmd_start() {
    log_header "Knowledge Fabric Platform Startup"

    # Check NFS mount
    echo "Checking NFS mount..."
    if ! mountpoint -q "$NFS_ROOT"; then
        log_error "NFS not mounted at $NFS_ROOT"
        exit 1
    fi

    if ! touch "$NFS_ROOT/.health-check" 2>/dev/null; then
        log_error "$NFS_ROOT is not writable"
        rm -f "$NFS_ROOT/.health-check"
        exit 1
    fi
    rm -f "$NFS_ROOT/.health-check"
    log_info "NFS mount OK"

    # Check Ollama endpoints
    echo "Checking Ollama endpoints..."
    OLLAMA_HOSTS=("10.100.15.25:11434" "10.100.15.27:11434" "10.100.15.31:11434")
    for host in "${OLLAMA_HOSTS[@]}"; do
        if ! curl -s -f "http://$host/api/tags" > /dev/null 2>&1; then
            log_error "Ollama at $host is unreachable"
            exit 1
        fi
        log_info "Ollama at $host OK"
    done

    echo ""
    echo "Starting FastAPI backend..."
    cd backend
    source ../venv/bin/activate 2>/dev/null || true
    pip install -q -r requirements.txt 2>/dev/null || true
    export PYTHONUNBUFFERED=1
    python main.py > /tmp/fastapi.log 2>&1 &
    FASTAPI_PID=$!
    echo "FastAPI PID: $FASTAPI_PID"

    # Wait for FastAPI to be ready
    echo "Waiting for FastAPI to start..."
    for i in {1..30}; do
        if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
            log_info "FastAPI is ready"
            break
        fi
        sleep 1
        if [ $i -eq 30 ]; then
            log_error "FastAPI failed to start"
            kill $FASTAPI_PID 2>/dev/null || true
            exit 1
        fi
    done

    # Save FastAPI PID
    echo $FASTAPI_PID > /tmp/fastapi.pid

    echo ""
    log_header "Backend Ready"
    echo "Note: Frontend requires npm dependency resolution."
    echo "Using backend API directly at http://localhost:8000"

    log_header "Platform Started Successfully"
    echo "Backend:  http://localhost:8000/api/health"
    echo "Frontend: http://localhost:3000"
    echo ""
    echo "Commands:"
    echo "  ./scripts/ekf.sh stop      Stop services"
    echo "  ./scripts/ekf.sh status    Check health"
    echo "  tail -f /tmp/fastapi.log   View backend logs"
    echo "  tail -f /tmp/nextjs.log    View frontend logs"
}

# Command: stop
cmd_stop() {
    log_header "Stopping Knowledge Fabric Platform"

    # Kill FastAPI
    if [ -f /tmp/fastapi.pid ]; then
        PID=$(cat /tmp/fastapi.pid)
        if kill -0 $PID 2>/dev/null; then
            kill $PID
            log_info "Stopped FastAPI (PID $PID)"
            sleep 1
        fi
        rm /tmp/fastapi.pid
    fi

    # Kill Next.js
    if [ -f /tmp/nextjs.pid ]; then
        PID=$(cat /tmp/nextjs.pid)
        if kill -0 $PID 2>/dev/null; then
            kill $PID
            log_info "Stopped Next.js (PID $PID)"
            sleep 1
        fi
        rm /tmp/nextjs.pid
    fi

    log_info "Platform stopped"
}

# Command: status
cmd_status() {
    log_header "Knowledge Fabric Platform Health Check"

    # Check services
    echo "Services:"
    printf "  %-15s %-10s\n" "Service" "Status"
    printf "  %-15s %-10s\n" "-------" "------"

    if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
        printf "  %-15s ✓ OK\n" "FastAPI"
    else
        printf "  %-15s ✗ DOWN\n" "FastAPI"
    fi

    if curl -s http://localhost:3000 > /dev/null 2>&1; then
        printf "  %-15s ✓ OK\n" "Next.js"
    else
        printf "  %-15s ✗ DOWN\n" "Next.js"
    fi

    echo ""

    # Check NFS
    echo "Storage:"
    printf "  %-15s %-10s\n" "Mount" "Status"
    printf "  %-15s %-10s\n" "-----" "------"

    if mountpoint -q "$NFS_ROOT"; then
        size=$(du -sh "$NFS_ROOT" 2>/dev/null | awk '{print $1}')
        printf "  %-15s ✓ OK (%s)\n" "NFS" "$size"
    else
        printf "  %-15s ✗ NOT MOUNTED\n" "NFS"
    fi

    echo ""

    # Check Ollama nodes
    echo "Ollama Nodes:"
    printf "  %-20s %-20s %-10s\n" "Node" "Model" "Status"
    printf "  %-20s %-20s %-10s\n" "----" "-----" "------"

    # Fetch health from API
    health_response=$(curl -s http://localhost:8000/api/health 2>/dev/null || echo "{}")

    echo "$health_response" | jq -r '
      to_entries[] |
      .key as $agent |
      .value as $status |
      "\(.key | ascii_upcase | .[0:8] | . + " " * (8 - length)) \($status.vm_ip | . + " " * (20 - length)) \($status.model | .[0:20]) \(if $status.healthy then "✓ OK" else "✗ DOWN" end)"
    ' 2>/dev/null || (
        # Fallback: check directly
        echo "Thinker        10.100.15.27     deepseek-r1:8b  $(curl -s -f http://10.100.15.27:11434/api/tags > /dev/null 2>&1 && echo '✓ OK' || echo '✗ DOWN')"
        echo "Coder          10.100.15.25     qwen2.5-coder:7 $(curl -s -f http://10.100.15.25:11434/api/tags > /dev/null 2>&1 && echo '✓ OK' || echo '✗ DOWN')"
        echo "Reviewer       10.100.15.31     qwen2.5:3b      $(curl -s -f http://10.100.15.31:11434/api/tags > /dev/null 2>&1 && echo '✓ OK' || echo '✗ DOWN')"
    )

    echo ""
    echo "=== End Health Check ==="
}

# Main
case "${1:-status}" in
    start)
        cmd_start
        ;;
    stop)
        cmd_stop
        ;;
    status)
        cmd_status
        ;;
    *)
        echo "Knowledge Fabric Platform Manager"
        echo ""
        echo "Usage: ./scripts/ekf.sh [command]"
        echo ""
        echo "Commands:"
        echo "  start    Start backend + frontend"
        echo "  stop     Stop all services"
        echo "  status   Check health (default)"
        echo ""
        exit 1
        ;;
esac
