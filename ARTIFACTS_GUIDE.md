# Artifacts Organization Guide

## Directory Structure

```
/mnt/agent_workspace/
├── artifacts/                    # MAIN: Organized by Job ID
│   ├── [JOB_ID_1]/
│   │   ├── job.json             # Job metadata + status
│   │   ├── plan.md              # Planning stage output
│   │   ├── code.py              # Generated Python code
│   │   ├── review.md            # Code review (PASS/FAIL)
│   │   ├── verdict.md           # Final decision (ACCEPT/FIX)
│   │   └── INDEX.txt            # File summary
│   ├── [JOB_ID_2]/
│   │   └── (same structure)
│   └── ... (20+ jobs)
│
├── code/                        # Original: Raw code artifacts
│   ├── [JOB_ID]_plan.md
│   ├── [JOB_ID].py
│   └── ...
│
├── reviews/                     # Original: Review artifacts
│   ├── [JOB_ID]_review.md
│   └── ...
│
├── final/                       # Original: Verdict artifacts
│   ├── [JOB_ID]_verdict.md
│   └── ...
│
├── jobs/                        # Original: Job metadata
│   ├── [JOB_ID].json
│   └── ...
│
└── logs/                        # Execution logs
    └── ...
```

## How to Read Artifacts

### Option 1: Read by Job ID (Recommended)

Navigate to the job's organized folder:

```bash
# List all jobs
ls -1 /mnt/agent_workspace/artifacts/ | head -10

# View specific job
JOB_ID="d4c6ce37-aa52-41eb-be03-e05d8a33e6f1"
ls -lah /mnt/agent_workspace/artifacts/$JOB_ID/

# Read planning stage
cat /mnt/agent_workspace/artifacts/$JOB_ID/plan.md

# Read generated code
cat /mnt/agent_workspace/artifacts/$JOB_ID/code.py

# Read review result
cat /mnt/agent_workspace/artifacts/$JOB_ID/review.md

# Read final verdict
cat /mnt/agent_workspace/artifacts/$JOB_ID/verdict.md

# Read job metadata
cat /mnt/agent_workspace/artifacts/$JOB_ID/job.json | jq .
```

### Option 2: View Job Index

Each job has an `INDEX.txt` file summarizing contents:

```bash
cat /mnt/agent_workspace/artifacts/$JOB_ID/INDEX.txt
```

Example output:
```
JOB ID: d4c6ce37-aa52-41eb-be03-e05d8a33e6f1
Created: Tue May 20 02:33:15 UTC 2026
Artifacts: 4

Files:
  - job.json      (job metadata)
  - plan.md       (planning stage output)
  - code.py       (coder stage output)
  - review.md     (reviewer stage output)
  - verdict.md    (final verdict)
```

## File Contents Reference

### job.json
**What it contains:** Complete job metadata and status

**Read with:**
```bash
cat $JOB_ID/job.json | jq .
```

**Key fields:**
```json
{
  "job_id": "uuid",
  "status": "COMPLETE | FAILED | PLANNING | ...",
  "current_stage": "PLANNING | CODING | REVIEWING | DECISION | COMPLETE",
  "title": "Task title",
  "description": "Task description",
  "created_at": "ISO8601 timestamp",
  "stages": {
    "PLANNING": {"started_at": "...", "completed_at": "..."},
    "CODING": {"started_at": "...", "completed_at": "..."},
    "REVIEWING": {"started_at": "...", "completed_at": "..."},
    "DECISION": {"started_at": "...", "completed_at": "..."},
    "COMPLETE": {"started_at": "...", "completed_at": "..."}
  },
  "artifacts": {
    "plan": "/path/to/plan.md",
    "code": "/path/to/code.py",
    "review": "/path/to/review.md",
    "verdict": "/path/to/verdict.md"
  }
}
```

### plan.md
**What it contains:** High-level implementation plan (3 bullets max)

**Example:**
```markdown
- Define a function named `add` that takes two parameters, `a` and `b`.
- Inside the function, return the result of adding `a` and `b`.
- Ensure the function works with numbers.
```

**Read with:**
```bash
cat $JOB_ID/plan.md
```

### code.py
**What it contains:** Generated Python code (raw, no markdown)

**Example:**
```python
def add(a, b):
    return a + b
```

**Read with:**
```bash
cat $JOB_ID/code.py
# Or execute it
python $JOB_ID/code.py
```

### review.md
**What it contains:** Code review result (one-word PASS or FAIL)

**Possible values:**
```
PASS
```
or
```
FAIL: syntax error on line 3
```

**Read with:**
```bash
cat $JOB_ID/review.md
```

### verdict.md
**What it contains:** Final decision (ACCEPT or FIX_REQUIRED)

**Example:**
```
ACCEPT: Code review passed. Ready to merge.
```

or

```
FIX_REQUIRED: FAIL: syntax error on line 3
```

**Read with:**
```bash
cat $JOB_ID/verdict.md
```

## Querying Artifacts

### List all jobs with status

```bash
for dir in /mnt/agent_workspace/artifacts/*/; do
  JOB_ID=$(basename "$dir")
  STATUS=$(jq -r '.status' "$dir/job.json" 2>/dev/null || echo "unknown")
  echo "$JOB_ID: $STATUS"
done
```

### Find jobs by status

```bash
# Find all COMPLETE jobs
for dir in /mnt/agent_workspace/artifacts/*/; do
  STATUS=$(jq -r '.status' "$dir/job.json" 2>/dev/null)
  if [ "$STATUS" = "COMPLETE" ]; then
    echo $(basename "$dir")
  fi
done

# Find all FAILED jobs
for dir in /mnt/agent_workspace/artifacts/*/; do
  STATUS=$(jq -r '.status' "$dir/job.json" 2>/dev/null)
  if [ "$STATUS" = "FAILED" ]; then
    echo $(basename "$dir")
  fi
done
```

### Get timing information

```bash
JOB_ID="..."
cat /mnt/agent_workspace/artifacts/$JOB_ID/job.json | jq '.stages | to_entries[] | {stage: .key, started: .value.started_at, completed: .value.completed_at}'
```

### Check if code passed review

```bash
JOB_ID="..."
REVIEW=$(cat /mnt/agent_workspace/artifacts/$JOB_ID/review.md)
if [[ $REVIEW == PASS* ]]; then
  echo "✓ Code passed review"
else
  echo "✗ Code needs fixes: $REVIEW"
fi
```

## Example: Complete Job Analysis

```bash
#!/bin/bash
JOB_ID="d4c6ce37-aa52-41eb-be03-e05d8a33e6f1"
DIR="/mnt/agent_workspace/artifacts/$JOB_ID"

echo "=== JOB ANALYSIS ==="
echo ""
echo "Job ID: $JOB_ID"
echo "Title: $(jq -r '.title' $DIR/job.json)"
echo "Status: $(jq -r '.status' $DIR/job.json)"
echo ""

echo "=== PLANNING STAGE ==="
cat $DIR/plan.md
echo ""

echo "=== GENERATED CODE ==="
cat $DIR/code.py
echo ""

echo "=== CODE REVIEW ==="
cat $DIR/review.md
echo ""

echo "=== FINAL VERDICT ==="
cat $DIR/verdict.md
echo ""

echo "=== STAGE TIMINGS ==="
jq -r '.stages | to_entries[] | select(.value.started_at != null) | "\(.key): \(.value.started_at) → \(.value.completed_at // "pending")"' $DIR/job.json
```

## Folder Structure for Testing

### Recommended Testing Flow

1. **Check Job Status**
   ```bash
   cat /mnt/agent_workspace/artifacts/[JOB_ID]/job.json | jq '.status'
   ```

2. **Review the Plan**
   ```bash
   cat /mnt/agent_workspace/artifacts/[JOB_ID]/plan.md
   ```

3. **Review Generated Code**
   ```bash
   cat /mnt/agent_workspace/artifacts/[JOB_ID]/code.py
   ```

4. **Check Review Result**
   ```bash
   cat /mnt/agent_workspace/artifacts/[JOB_ID]/review.md
   ```

5. **Check Final Verdict**
   ```bash
   cat /mnt/agent_workspace/artifacts/[JOB_ID]/verdict.md
   ```

6. **Analyze Execution Time**
   ```bash
   cat /mnt/agent_workspace/artifacts/[JOB_ID]/job.json | jq '.stages.COMPLETE.completed_at - .created_at'
   ```

## All Available Jobs

List all 20 organized jobs:

```bash
ls -1 /mnt/agent_workspace/artifacts/ | sort
```

Currently available:
- `2a5eb996-3d3f-4c1d-8fbb-2803f47938ff` (4 artifacts)
- `541eb4e1-c86d-47ca-a8f6-a680e82ccb01` (4 artifacts)
- `57f11747-bb85-469e-9dde-de83a40046fd` (4 artifacts)
- `8b655cea-84aa-4448-97c9-86e375b17513` (4 artifacts)
- `8d396540-b5ea-4188-9d6b-5a1bbacc6aa5` (4 artifacts)
- `90e2a80f-dceb-4ca2-8ae8-49c4ba8f99e9` (4 artifacts)
- `91052fd4-dda1-4592-846d-9ef3e72bdd77` (4 artifacts)
- `ac7536b9-e101-466f-88ca-64682f662b01` (4 artifacts)
- `b2eff929-722c-477f-bef6-12581b66d2c0` (4 artifacts)
- `d4c6ce37-aa52-41eb-be03-e05d8a33e6f1` (4 artifacts)
- ... and 10 more

## Storage Statistics

```bash
# Total size
du -sh /mnt/agent_workspace/artifacts/

# Count by status
echo "COMPLETE jobs:"; find /mnt/agent_workspace/artifacts -name "job.json" -exec grep -l '"status": "COMPLETE"' {} \; | wc -l
echo "FAILED jobs:"; find /mnt/agent_workspace/artifacts -name "job.json" -exec grep -l '"status": "FAILED"' {} \; | wc -l

# Largest artifacts
du -sh /mnt/agent_workspace/artifacts/*/ | sort -rh | head -10
```

## Quick Commands

```bash
# View all jobs in a table
for d in /mnt/agent_workspace/artifacts/*/; do 
  ID=$(basename "$d")
  STATUS=$(jq -r '.status' "$d/job.json" 2>/dev/null)
  CREATED=$(jq -r '.created_at' "$d/job.json" 2>/dev/null)
  echo "$ID | $STATUS | $CREATED"
done

# Find fastest job
for d in /mnt/agent_workspace/artifacts/*/; do
  TIME=$(jq -r '.stages.COMPLETE.completed_at - .created_at' "$d/job.json" 2>/dev/null | xargs -I {} sh -c 'echo "scale=0; {}" | bc')
  [ ! -z "$TIME" ] && echo "$(basename "$d"): ${TIME}s"
done | sort -t: -k2 -n | head -1

# Export job as JSON
JOB_ID="..."; cat /mnt/agent_workspace/artifacts/$JOB_ID/job.json | jq . > /tmp/job-export.json

# Create job summary
JOB_ID="..."; cat > /tmp/summary.md << EOF
# Job Summary: $JOB_ID

## Plan
\`\`\`
$(cat /mnt/agent_workspace/artifacts/$JOB_ID/plan.md)
\`\`\`

## Code
\`\`\`python
$(cat /mnt/agent_workspace/artifacts/$JOB_ID/code.py)
\`\`\`

## Review
$(cat /mnt/agent_workspace/artifacts/$JOB_ID/review.md)

## Verdict
$(cat /mnt/agent_workspace/artifacts/$JOB_ID/verdict.md)
EOF
```

## Testing Guidelines

### Reading Requirements

1. **From job.json:** Get complete metadata + status
   ```bash
   cat /mnt/agent_workspace/artifacts/$JOB_ID/job.json
   ```

2. **From plan.md:** Understand the implementation approach
   ```bash
   cat /mnt/agent_workspace/artifacts/$JOB_ID/plan.md
   ```

3. **From code.py:** Review the generated code
   ```bash
   cat /mnt/agent_workspace/artifacts/$JOB_ID/code.py
   ```

4. **From review.md + verdict.md:** Check if code meets requirements
   ```bash
   cat /mnt/agent_workspace/artifacts/$JOB_ID/review.md
   cat /mnt/agent_workspace/artifacts/$JOB_ID/verdict.md
   ```

### Validation Checklist

- [ ] Job created successfully (status != FAILED)
- [ ] All 4 artifact files present (plan, code, review, verdict)
- [ ] Plan is 3 bullets or less
- [ ] Code is syntactically valid
- [ ] Review is PASS or FAIL (one word + optional reason)
- [ ] Verdict is ACCEPT or FIX_REQUIRED
- [ ] Execution time < 45 seconds
- [ ] Artifacts are readable and parseable

## Next Steps for Testing

1. Pick a job ID from the list above
2. Read the INDEX.txt to understand what's available
3. Follow "Recommended Testing Flow" section
4. Verify all artifacts are present and correct
5. Check execution time against target (<45s)

Ready to test! 🚀
