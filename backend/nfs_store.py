import json
from datetime import datetime
from pathlib import Path
from typing import Optional


class NFSStore:
    """Abstraction for NFS-backed storage."""

    def __init__(self, nfs_root: str):
        self.nfs_root = Path(nfs_root)
        self.jobs_dir = self.nfs_root / "jobs"
        self.code_dir = self.nfs_root / "code"
        self.reviews_dir = self.nfs_root / "reviews"
        self.final_dir = self.nfs_root / "final"
        self.logs_dir = self.nfs_root / "logs"

        # Create all directories
        for d in [self.jobs_dir, self.code_dir, self.reviews_dir, self.final_dir, self.logs_dir]:
            d.mkdir(parents=True, exist_ok=True)

    def _get_job_path(self, job_id: str) -> Path:
        return self.jobs_dir / f"{job_id}.json"

    def create_job(self, job_id: str, title: str, description: str) -> dict:
        """Create a new job record."""
        job = {
            "job_id": job_id,
            "title": title,
            "description": description,
            "created_at": datetime.utcnow().isoformat(),
            "status": "QUEUED",
            "current_stage": "QUEUED",
            "stages": {
                "QUEUED": {"started_at": None, "completed_at": None},
                "PLANNING": {"started_at": None, "completed_at": None},
                "CODING": {"started_at": None, "completed_at": None},
                "REVIEWING": {"started_at": None, "completed_at": None},
                "DECISION": {"started_at": None, "completed_at": None},
                "COMPLETE": {"started_at": None, "completed_at": None},
            },
            "artifacts": {
                "plan": None,
                "code": None,
                "review": None,
                "verdict": None,
            },
            "logs": [],
            "error": None,
        }
        self.save_job(job_id, job)
        return job

    def load_job(self, job_id: str) -> Optional[dict]:
        """Load job from NFS."""
        path = self._get_job_path(job_id)
        if not path.exists():
            return None
        return json.loads(path.read_text())

    def save_job(self, job_id: str, job: dict) -> None:
        """Persist job to NFS."""
        path = self._get_job_path(job_id)
        path.write_text(json.dumps(job, indent=2))

    def list_jobs(self) -> list:
        """List all jobs, most recent first."""
        jobs = []
        if self.jobs_dir.exists():
            for job_file in sorted(self.jobs_dir.glob("*.json"), reverse=True):
                jobs.append(json.loads(job_file.read_text()))
        return jobs

    def update_stage(self, job_id: str, stage: str, started: bool = False, completed: bool = False) -> None:
        """Update stage timestamps."""
        job = self.load_job(job_id)
        if not job:
            return
        now = datetime.utcnow().isoformat()
        if started:
            job["stages"][stage]["started_at"] = now
            job["current_stage"] = stage
            job["status"] = stage
        if completed:
            job["stages"][stage]["completed_at"] = now
        self.save_job(job_id, job)

    def write_artifact(self, job_id: str, artifact_type: str, content: str) -> str:
        """Write artifact to NFS and return path."""
        if artifact_type == "plan":
            path = self.code_dir / f"{job_id}_plan.md"
        elif artifact_type == "code":
            path = self.code_dir / f"{job_id}.py"
        elif artifact_type == "review":
            path = self.reviews_dir / f"{job_id}_review.md"
        elif artifact_type == "verdict":
            path = self.final_dir / f"{job_id}_verdict.md"
        else:
            raise ValueError(f"Unknown artifact type: {artifact_type}")

        path.write_text(content)

        # Update job record
        job = self.load_job(job_id)
        if job:
            job["artifacts"][artifact_type] = str(path)
            self.save_job(job_id, job)

        return str(path)

    def read_artifact(self, artifact_path: str) -> Optional[str]:
        """Read artifact file."""
        path = Path(artifact_path)
        if not path.exists():
            return None
        return path.read_text()

    def append_log(self, job_id: str, line: str) -> None:
        """Append a log line to the job."""
        job = self.load_job(job_id)
        if job:
            job["logs"].append({"timestamp": datetime.utcnow().isoformat(), "message": line})
            self.save_job(job_id, job)

    def set_error(self, job_id: str, error: str) -> None:
        """Set job error and mark as FAILED."""
        job = self.load_job(job_id)
        if job:
            job["error"] = error
            job["status"] = "FAILED"
            job["current_stage"] = "FAILED"
            self.save_job(job_id, job)

    def mark_complete(self, job_id: str) -> None:
        """Mark job as complete."""
        job = self.load_job(job_id)
        if job:
            job["status"] = "COMPLETE"
            job["current_stage"] = "COMPLETE"
            now = datetime.utcnow().isoformat()
            job["stages"]["COMPLETE"]["started_at"] = now
            job["stages"]["COMPLETE"]["completed_at"] = now
            self.save_job(job_id, job)
