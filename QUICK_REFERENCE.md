# Quick Reference - Job Artifacts

## All Folders Explained

| Folder | Contains | Use Case |
|--------|----------|----------|
| `/mnt/agent_workspace/artifacts/[JOB_ID]/` | **ORGANIZED** - All 4 artifacts + job.json + index | ✓ **Use this for testing** |
| `/mnt/agent_workspace/code/` | Raw plan + code files | Original storage (backup) |
| `/mnt/agent_workspace/reviews/` | Raw review files | Original storage (backup) |
| `/mnt/agent_workspace/final/` | Raw verdict files | Original storage (backup) |
| `/mnt/agent_workspace/jobs/` | Raw job metadata (JSON) | Original storage (backup) |

## 5-Second Read Guide

```bash
# Pick a job ID
JOB_ID="d4c6ce37-aa52-41eb-be03-e05d8a33e6f1"

# Read everything in order
cat /mnt/agent_workspace/artifacts/$JOB_ID/INDEX.txt      # Summary
cat /mnt/agent_workspace/artifacts/$JOB_ID/plan.md        # Step 1: Plan
cat /mnt/agent_workspace/artifacts/$JOB_ID/code.py        # Step 2: Code
cat /mnt/agent_workspace/artifacts/$JOB_ID/review.md      # Step 3: Review
cat /mnt/agent_workspace/artifacts/$JOB_ID/verdict.md     # Step 4: Verdict
```

## File Breakdown

### plan.md
- **What:** Implementation strategy (3 bullets)
- **Read:** `cat $JOB_ID/plan.md`
- **Example:**
```
- Create function named `add`
- Takes two parameters `a` and `b`
- Returns their sum
```

### code.py
- **What:** Generated Python code (executable)
- **Read:** `cat $JOB_ID/code.py`
- **Run:** `python $JOB_ID/code.py`
- **Example:**
```python
def add(a, b):
    return a + b
```

### review.md
- **What:** Code validation result
- **Read:** `cat $JOB_ID/review.md`
- **Values:** `PASS` or `FAIL: [reason]`
- **Example:**
```
PASS
```

### verdict.md
- **What:** Final decision
- **Read:** `cat $JOB_ID/verdict.md`
- **Values:** `ACCEPT: ...` or `FIX_REQUIRED: ...`
- **Example:**
```
ACCEPT: Code review passed. Ready to merge.
```

### job.json
- **What:** Complete metadata (status, timestamps, etc)
- **Read:** `cat $JOB_ID/job.json | jq .`
- **Extract status:** `jq '.status' $JOB_ID/job.json`
- **Extract timing:** `jq '.stages' $JOB_ID/job.json`

## Folder Navigation

```
Each job is a directory:
/mnt/agent_workspace/artifacts/
├── 2a5eb996-3d3f-4c1d-8fbb-2803f47938ff/  ← Job ID (use this)
│   ├── job.json       ← Job metadata
│   ├── plan.md        ← Step 1
│   ├── code.py        ← Step 2
│   ├── review.md      ← Step 3
│   ├── verdict.md     ← Step 4
│   └── INDEX.txt      ← Summary
├── 541eb4e1-c86d-47ca-a8f6-a680e82ccb01/
│   └── (same structure)
└── ... (18 more jobs)
```

## Testing Checklist

For each job, verify:
- [ ] Job folder exists: `/mnt/agent_workspace/artifacts/[JOB_ID]/`
- [ ] Status is COMPLETE: `jq '.status' job.json`
- [ ] plan.md: readable, 3 bullets max
- [ ] code.py: valid Python syntax
- [ ] review.md: PASS or FAIL
- [ ] verdict.md: ACCEPT or FIX_REQUIRED
- [ ] Execution time < 45s: `jq '.stages.COMPLETE.completed_at - .created_at' job.json`

## All 20 Jobs

```bash
# List them
ls -1 /mnt/agent_workspace/artifacts/

# Count completed
find /mnt/agent_workspace/artifacts -name "job.json" -exec grep -l 'COMPLETE' {} \; | wc -l

# Find fastest
for d in /mnt/agent_workspace/artifacts/*/; do basename "$d"; done | while read id; do
  TIME=$(jq '.stages.COMPLETE.completed_at - .created_at' /mnt/agent_workspace/artifacts/$id/job.json 2>/dev/null)
  echo "$id: ${TIME}s"
done | sort -t: -k2 -n | head -5
```

## Reading Requirements (Entry Points)

### If you want to understand a job:
1. **Start:** `cat $JOB_ID/INDEX.txt`
2. **Then:** `cat $JOB_ID/job.json | jq .`
3. **Then:** `cat $JOB_ID/plan.md`
4. **Then:** `cat $JOB_ID/code.py`
5. **Then:** `cat $JOB_ID/review.md`
6. **Then:** `cat $JOB_ID/verdict.md`

### If you want only the code:
```bash
cat $JOB_ID/code.py
```

### If you want to verify it passed:
```bash
cat $JOB_ID/review.md
cat $JOB_ID/verdict.md
```

### If you want timing:
```bash
jq '.stages | to_entries[] | "\(.key): \(.value.started_at) to \(.value.completed_at)"' $JOB_ID/job.json
```

## Common Queries

```bash
# Find a specific job
find /mnt/agent_workspace/artifacts -name "code.py" -path "*d4c6ce37*"

# Show all job IDs
ls /mnt/agent_workspace/artifacts/ | sort

# Show job status
ls /mnt/agent_workspace/artifacts/ | while read id; do
  echo -n "$id: "
  jq -r '.status' /mnt/agent_workspace/artifacts/$id/job.json 2>/dev/null || echo "unknown"
done

# Export specific job
JOB_ID="..." && tar -czf /tmp/$JOB_ID.tar.gz /mnt/agent_workspace/artifacts/$JOB_ID/

# Copy all jobs locally
cp -r /mnt/agent_workspace/artifacts /tmp/all-jobs/
```

## Folder Locations Summary

```
ORGANIZED (Use for testing):
  └── /mnt/agent_workspace/artifacts/[JOB_ID]/*

ORIGINAL (Backup):
  ├── /mnt/agent_workspace/code/          (100K)
  ├── /mnt/agent_workspace/reviews/       (56K)
  ├── /mnt/agent_workspace/final/         (52K)
  └── /mnt/agent_workspace/jobs/          (900K)
```

---

**Ready to test!** Pick any job ID from `/mnt/agent_workspace/artifacts/` and follow the 5-second read guide above.
