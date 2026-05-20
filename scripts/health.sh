#!/bin/bash

set -e

# Load environment
if [ -f .env ]; then
    export $(cat .env | xargs)
else
    echo "Error: .env file not found."
    exit 1
fi

echo "=== Knowledge Fabric Platform Health Check ==="
echo ""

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
