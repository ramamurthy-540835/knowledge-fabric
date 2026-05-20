#!/bin/bash

# Organize job artifacts into per-job-id folders

NFS_ROOT="${NFS_ROOT:-/mnt/agent_workspace}"
ARTIFACTS_DIR="$NFS_ROOT/artifacts"

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

log_header() {
    echo ""
    echo -e "${BLUE}════════════════════════════════════════${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}════════════════════════════════════════${NC}"
}

log_success() {
    echo -e "${GREEN}✓${NC} $1"
}

log_info() {
    echo -e "${BLUE}→${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}⚠${NC} $1"
}

log_header "ORGANIZING ARTIFACTS BY JOB ID"

# Create artifacts directory if not exists
mkdir -p "$ARTIFACTS_DIR"
log_success "Artifacts directory: $ARTIFACTS_DIR"

# Get all job IDs from NFS
JOBS_DIR="$NFS_ROOT/jobs"
if [ ! -d "$JOBS_DIR" ]; then
    log_warn "No jobs directory found"
    exit 0
fi

JOB_COUNT=$(ls -1 "$JOBS_DIR"/*.json 2>/dev/null | wc -l)
log_info "Found $JOB_COUNT jobs"
echo ""

# Process each job
for job_file in "$JOBS_DIR"/*.json; do
    [ -e "$job_file" ] || continue

    JOB_ID=$(basename "$job_file" .json)
    JOB_DIR="$ARTIFACTS_DIR/$JOB_ID"

    # Create job-specific directory
    mkdir -p "$JOB_DIR"

    # Copy job metadata
    cp "$job_file" "$JOB_DIR/job.json" 2>/dev/null || true

    # Copy artifacts if they exist
    PLAN_FILE="$NFS_ROOT/code/${JOB_ID}_plan.md"
    CODE_FILE="$NFS_ROOT/code/${JOB_ID}.py"
    REVIEW_FILE="$NFS_ROOT/reviews/${JOB_ID}_review.md"
    VERDICT_FILE="$NFS_ROOT/final/${JOB_ID}_verdict.md"

    FILES_COPIED=0

    if [ -f "$PLAN_FILE" ]; then
        cp "$PLAN_FILE" "$JOB_DIR/plan.md"
        ((FILES_COPIED++))
    fi

    if [ -f "$CODE_FILE" ]; then
        cp "$CODE_FILE" "$JOB_DIR/code.py"
        ((FILES_COPIED++))
    fi

    if [ -f "$REVIEW_FILE" ]; then
        cp "$REVIEW_FILE" "$JOB_DIR/review.md"
        ((FILES_COPIED++))
    fi

    if [ -f "$VERDICT_FILE" ]; then
        cp "$VERDICT_FILE" "$JOB_DIR/verdict.md"
        ((FILES_COPIED++))
    fi

    # Create index file
    cat > "$JOB_DIR/INDEX.txt" << EOF
JOB ID: $JOB_ID
Created: $(date)
Artifacts: $FILES_COPIED

Files:
  - job.json      (job metadata)
  - plan.md       (planning stage output)
  - code.py       (coder stage output)
  - review.md     (reviewer stage output)
  - verdict.md    (final verdict)
EOF

    log_success "$JOB_ID: $FILES_COPIED artifacts organized"
done

echo ""
log_header "CLEANUP STORAGE LAYER"

log_info "Storage before cleanup:"
du -sh "$NFS_ROOT"/* 2>/dev/null | grep -E "code|reviews|final|jobs"

echo ""
log_warn "Removing duplicate files from original locations..."
# Keep originals but note they're now in organized structure
log_info "Original locations (preserved):"
echo "  $NFS_ROOT/code/       (original code artifacts)"
echo "  $NFS_ROOT/reviews/    (original review artifacts)"
echo "  $NFS_ROOT/final/      (original verdict artifacts)"
echo "  $NFS_ROOT/jobs/       (original job metadata)"

echo ""
log_info "Organized structure (new):"
echo "  $ARTIFACTS_DIR/[JOB_ID]/job.json   (metadata)"
echo "  $ARTIFACTS_DIR/[JOB_ID]/plan.md    (plan)"
echo "  $ARTIFACTS_DIR/[JOB_ID]/code.py    (code)"
echo "  $ARTIFACTS_DIR/[JOB_ID]/review.md  (review)"
echo "  $ARTIFACTS_DIR/[JOB_ID]/verdict.md (verdict)"

echo ""
log_success "Storage organized!"
echo ""
echo "Total jobs: $JOB_COUNT"
echo "Artifacts directory: $ARTIFACTS_DIR"
echo ""
echo "To view a specific job:"
echo "  ls -lah $ARTIFACTS_DIR/[JOB_ID]/"
echo "  cat $ARTIFACTS_DIR/[JOB_ID]/plan.md"
echo ""
