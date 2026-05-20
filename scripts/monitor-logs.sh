#!/bin/bash

# Live log monitor for Knowledge Fabric jobs

NFS_ROOT="${NFS_ROOT:-/mnt/agent_workspace}"

if [ ! -d "$NFS_ROOT" ]; then
    echo "Error: NFS_ROOT not found at $NFS_ROOT"
    exit 1
fi

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

clear

echo -e "${BLUE}════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE}  Knowledge Fabric Live Log Monitor${NC}"
echo -e "${BLUE}════════════════════════════════════════════════════════${NC}"
echo ""
echo -e "NFS Root: ${GREEN}$NFS_ROOT${NC}"
echo ""
echo "Directories:"
echo -e "  ${YELLOW}Jobs:${NC}     $(ls -1 $NFS_ROOT/jobs 2>/dev/null | wc -l) job(s)"
echo -e "  ${YELLOW}Code:${NC}     $(ls -1 $NFS_ROOT/code 2>/dev/null | wc -l) artifact(s)"
echo -e "  ${YELLOW}Reviews:${NC}  $(ls -1 $NFS_ROOT/reviews 2>/dev/null | wc -l) review(s)"
echo -e "  ${YELLOW}Final:${NC}    $(ls -1 $NFS_ROOT/final 2>/dev/null | wc -l) verdict(s)"
echo ""

# Function to display job status
show_jobs() {
    echo -e "${BLUE}─ Recent Jobs ─${NC}"

    if [ ! -d "$NFS_ROOT/jobs" ] || [ -z "$(ls -1 $NFS_ROOT/jobs 2>/dev/null)" ]; then
        echo "  (no jobs yet)"
        return
    fi

    # Show last 5 jobs
    ls -1t $NFS_ROOT/jobs/*.json 2>/dev/null | head -5 | while read job_file; do
        job_id=$(basename $job_file .json)
        status=$(jq -r '.status' $job_file 2>/dev/null || echo "unknown")
        stage=$(jq -r '.current_stage' $job_file 2>/dev/null || echo "unknown")

        case $status in
            COMPLETE)
                status_color="${GREEN}✓ $status${NC}"
                ;;
            FAILED)
                status_color="${RED}✗ $status${NC}"
                ;;
            *)
                status_color="${YELLOW}⟳ $status${NC}"
                ;;
        esac

        printf "  ${BLUE}%s${NC} | ${status_color} | Stage: %-12s\n" "${job_id:0:8}" "$stage"
    done
}

# Function to display recent artifacts
show_artifacts() {
    echo ""
    echo -e "${BLUE}─ Generated Artifacts ─${NC}"

    echo -e "  ${YELLOW}Plans:${NC}"
    ls -1t $NFS_ROOT/code/*_plan.md 2>/dev/null | head -3 | while read f; do
        lines=$(wc -l < "$f")
        echo "    • $(basename $f) ($lines lines)"
    done || echo "    (none)"

    echo -e "  ${YELLOW}Code:${NC}"
    ls -1t $NFS_ROOT/code/*.py 2>/dev/null | head -3 | while read f; do
        lines=$(wc -l < "$f")
        echo "    • $(basename $f) ($lines lines)"
    done || echo "    (none)"

    echo -e "  ${YELLOW}Reviews:${NC}"
    ls -1t $NFS_ROOT/reviews/*.md 2>/dev/null | head -3 | while read f; do
        lines=$(wc -l < "$f")
        echo "    • $(basename $f) ($lines lines)"
    done || echo "    (none)"

    echo -e "  ${YELLOW}Verdicts:${NC}"
    ls -1t $NFS_ROOT/final/*.md 2>/dev/null | head -3 | while read f; do
        lines=$(wc -l < "$f")
        echo "    • $(basename $f) ($lines lines)"
    done || echo "    (none)"
}

# Function to monitor file changes
monitor_changes() {
    echo ""
    echo -e "${BLUE}─ Live Monitor (Ctrl+C to stop) ─${NC}"
    echo ""

    # Use inotifywait if available, otherwise poll
    if command -v inotifywait &> /dev/null; then
        inotifywait -m -r -e modify,create --format '%T | %e | %f' \
            --timefmt '%H:%M:%S' \
            $NFS_ROOT/jobs $NFS_ROOT/code $NFS_ROOT/reviews $NFS_ROOT/final 2>/dev/null | \
            while read line; do
                echo "  $line"
            done
    else
        # Fallback: poll every 2 seconds
        echo "  (polling every 2 seconds - install inotify-tools for live updates)"
        echo ""

        last_check=$(find $NFS_ROOT -type f -newermt "2 minutes ago" 2>/dev/null | wc -l)

        while true; do
            current_check=$(find $NFS_ROOT -type f -newermt "2 minutes ago" 2>/dev/null | wc -l)

            if [ $current_check -gt $last_check ]; then
                find $NFS_ROOT -type f -newermt "2 minutes ago" 2>/dev/null | \
                    while read file; do
                        ts=$(date -r "$file" '+%H:%M:%S')
                        rel_path=${file#$NFS_ROOT/}
                        echo "  $ts | CREATE/MODIFY | $rel_path"
                    done
                last_check=$current_check
            fi

            sleep 2
        done
    fi
}

# Main display loop
show_jobs
show_artifacts
monitor_changes
