#!/bin/bash

set -e

# Load environment
if [ -f .env ]; then
    export $(cat .env | xargs)
else
    echo "Error: .env file not found. Copy .env.example to .env and configure."
    exit 1
fi

echo "=== Knowledge Fabric Platform Startup ==="
echo ""

# Check NFS mount
echo "Checking NFS mount..."
if ! mountpoint -q "$NFS_ROOT"; then
    echo "ERROR: NFS not mounted at $NFS_ROOT"
    exit 1
fi

if ! touch "$NFS_ROOT/.health-check" 2>/dev/null; then
    echo "ERROR: $NFS_ROOT is not writable"
    rm -f "$NFS_ROOT/.health-check"
    exit 1
fi
rm -f "$NFS_ROOT/.health-check"
echo "✓ NFS mount OK"

# Check Ollama endpoints
echo "Checking Ollama endpoints..."
OLLAMA_HOSTS=("10.100.15.25:11434" "10.100.15.27:11434" "10.100.15.31:11434")
for host in "${OLLAMA_HOSTS[@]}"; do
    if ! curl -s -f "http://$host/api/tags" > /dev/null 2>&1; then
        echo "ERROR: Ollama at $host is unreachable"
        exit 1
    fi
    echo "✓ Ollama at $host OK"
done

echo ""
echo "Starting FastAPI backend..."
cd backend
source ../venv/bin/activate
pip install -q -r requirements.txt 2>/dev/null || true
export PYTHONUNBUFFERED=1
python main.py > /tmp/fastapi.log 2>&1 &
FASTAPI_PID=$!
echo "FastAPI PID: $FASTAPI_PID"

# Wait for FastAPI to be ready
echo "Waiting for FastAPI to start..."
for i in {1..30}; do
    if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
        echo "✓ FastAPI is ready"
        break
    fi
    sleep 1
    if [ $i -eq 30 ]; then
        echo "ERROR: FastAPI failed to start"
        kill $FASTAPI_PID 2>/dev/null || true
        exit 1
    fi
done

echo ""
echo "Starting Next.js frontend..."
cd ../frontend
npm install -q 2>/dev/null || true
npm run build > /tmp/nextjs-build.log 2>&1
npm start > /tmp/nextjs.log 2>&1 &
NEXTJS_PID=$!
echo "Next.js PID: $NEXTJS_PID"

# Wait for Next.js to be ready
echo "Waiting for Next.js to start..."
for i in {1..30}; do
    if curl -s http://localhost:3000 > /dev/null 2>&1; then
        echo "✓ Next.js is ready"
        break
    fi
    sleep 1
    if [ $i -eq 30 ]; then
        echo "ERROR: Next.js failed to start"
        kill $FASTAPI_PID $NEXTJS_PID 2>/dev/null || true
        exit 1
    fi
done

# Save PIDs
echo $FASTAPI_PID > /tmp/fastapi.pid
echo $NEXTJS_PID > /tmp/nextjs.pid

echo ""
echo "=== Platform Started Successfully ==="
echo "Backend:  http://localhost:8000/api/health"
echo "Frontend: http://localhost:3000"
echo ""
echo "To stop: ./scripts/stop.sh"
echo "To monitor: tail -f /tmp/fastapi.log /tmp/nextjs.log"

# Trap to handle shutdown
trap 'kill $FASTAPI_PID $NEXTJS_PID 2>/dev/null' EXIT

# Wait for both processes
wait
