#!/bin/bash

set -e

echo "Stopping Knowledge Fabric platform..."

# Kill FastAPI
if [ -f /tmp/fastapi.pid ]; then
    PID=$(cat /tmp/fastapi.pid)
    if kill -0 $PID 2>/dev/null; then
        kill $PID
        echo "✓ Stopped FastAPI (PID $PID)"
        sleep 1
    fi
    rm /tmp/fastapi.pid
fi

# Kill Next.js
if [ -f /tmp/nextjs.pid ]; then
    PID=$(cat /tmp/nextjs.pid)
    if kill -0 $PID 2>/dev/null; then
        kill $PID
        echo "✓ Stopped Next.js (PID $PID)"
        sleep 1
    fi
    rm /tmp/nextjs.pid
fi

echo "Platform stopped."
