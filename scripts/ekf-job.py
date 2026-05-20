#!/usr/bin/env python3
"""
Knowledge Fabric Job Manager
CLI tool to create, monitor, and manage jobs
"""

import argparse
import json
import requests
import time
import sys
from datetime import datetime
from pathlib import Path
from typing import Optional

# Colors
GREEN = '\033[0;32m'
BLUE = '\033[0;34m'
YELLOW = '\033[1;33m'
RED = '\033[0;31m'
NC = '\033[0m'

# Config
API_BASE = "http://localhost:8000/api"
JOB_FILE = Path("/tmp/ekf-job-id.txt")
LOG_DIR = Path("/tmp")

class JobManager:
    def __init__(self, api_base: str = API_BASE):
        self.api = api_base
        self.start_time = None
        self.stage_start_time = None
        self.last_stage = None

    def _log(self, msg: str, color: str = NC):
        """Log with timestamp"""
        ts = datetime.now().strftime("%H:%M:%S")
        print(f"{BLUE}[{ts}]{NC} {color}{msg}{NC}")

    def _success(self, msg: str):
        """Log success"""
        self._log(f"✓ {msg}", GREEN)

    def _warn(self, msg: str):
        """Log warning"""
        self._log(f"! {msg}", YELLOW)

    def _error(self, msg: str):
        """Log error"""
        self._log(f"✗ {msg}", RED)

    def _elapsed(self) -> str:
        """Get elapsed time as HH:MM:SS"""
        if not self.start_time:
            return "00:00:00"
        elapsed = int(time.time() - self.start_time)
        hours = elapsed // 3600
        mins = (elapsed % 3600) // 60
        secs = elapsed % 60
        return f"{hours:02d}:{mins:02d}:{secs:02d}"

    def _stage_elapsed(self) -> str:
        """Get stage elapsed time"""
        if not self.stage_start_time:
            return "00:00:00"
        elapsed = int(time.time() - self.stage_start_time)
        hours = elapsed // 3600
        mins = (elapsed % 3600) // 60
        secs = elapsed % 60
        return f"{hours:02d}:{mins:02d}:{secs:02d}"

    def create_job(self, title: str, description: str) -> Optional[str]:
        """Create a new job"""
        try:
            self._log(f"Creating job: {title}")
            response = requests.post(
                f"{self.api}/jobs",
                json={"title": title, "description": description},
                timeout=10
            )
            if response.status_code == 200:
                job_id = response.json()["job_id"]
                JOB_FILE.write_text(job_id)
                self._success(f"Job created: {job_id}")
                return job_id
            else:
                self._error(f"Failed to create job: {response.status_code}")
                return None
        except Exception as e:
            self._error(f"Error creating job: {e}")
            return None

    def get_job(self, job_id: str) -> Optional[dict]:
        """Get job status"""
        try:
            response = requests.get(f"{self.api}/jobs/{job_id}", timeout=10)
            if response.status_code == 200:
                return response.json()
            return None
        except Exception:
            return None

    def download_artifact(self, job_id: str, artifact_type: str) -> Optional[str]:
        """Download artifact from job"""
        try:
            response = requests.get(
                f"{self.api}/jobs/{job_id}/artifact/{artifact_type}",
                timeout=10
            )
            if response.status_code == 200:
                return response.json()["content"]
            return None
        except Exception:
            return None

    def monitor_job(self, job_id: str, timeout: int = 600) -> bool:
        """Monitor job until complete or timeout"""
        self.start_time = time.time()
        elapsed = 0

        self._log(f"Monitoring job {job_id} (timeout: {timeout}s)")

        while elapsed < timeout:
            job = self.get_job(job_id)
            if not job:
                self._error("Failed to get job status")
                time.sleep(5)
                elapsed += 5
                continue

            status = job.get("status", "unknown")
            stage = job.get("current_stage", "unknown")
            error = job.get("error")

            # Track stage changes
            if stage != self.last_stage and stage != "unknown":
                if self.last_stage and self.last_stage != "QUEUED":
                    stage_time = self._stage_elapsed()
                    self._warn(f"Stage {self.last_stage} completed in {stage_time}")

                self._log(f"Entering stage: {stage}")
                self.stage_start_time = time.time()
                self.last_stage = stage

            # Print progress
            elapsed_str = self._elapsed()
            sys.stdout.write(
                f"\r{BLUE}[{elapsed_str}]{NC} Status: {status:<12} Stage: {stage:<10}"
            )
            sys.stdout.flush()

            # Check completion
            if status == "COMPLETE":
                print()  # newline
                self._success(f"Job completed in {self._elapsed()}")
                return True

            if status == "FAILED":
                print()  # newline
                self._error(f"Job failed: {error}")
                return False

            time.sleep(5)
            elapsed += 5

        print()  # newline
        self._error(f"Timeout after {self._elapsed()}")
        return False

    def display_job(self, job_id: str):
        """Display job details"""
        job = self.get_job(job_id)
        if not job:
            self._error("Job not found")
            return

        self._log("Job Details:")
        print(json.dumps({
            "job_id": job.get("job_id"),
            "status": job.get("status"),
            "stage": job.get("current_stage"),
            "title": job.get("title"),
            "created": job.get("created_at"),
        }, indent=2))

    def download_artifacts(self, job_id: str):
        """Download all artifacts from job"""
        self._log("Downloading artifacts...")

        artifacts_downloaded = 0

        # Plan
        plan = self.download_artifact(job_id, "plan")
        if plan:
            plan_file = LOG_DIR / "ekf-job-plan.md"
            plan_file.write_text(plan)
            self._success(f"Plan saved: {plan_file} ({len(plan.splitlines())} lines)")
            artifacts_downloaded += 1

        # Code
        code = self.download_artifact(job_id, "code")
        if code:
            code_file = LOG_DIR / "ekf-job-code.py"
            code_file.write_text(code)
            self._success(f"Code saved: {code_file} ({len(code.splitlines())} lines)")
            artifacts_downloaded += 1

        # Review
        review = self.download_artifact(job_id, "review")
        if review:
            review_file = LOG_DIR / "ekf-job-review.md"
            review_file.write_text(review)
            self._success(f"Review saved: {review_file} ({len(review.splitlines())} lines)")
            artifacts_downloaded += 1

        # Verdict
        verdict = self.download_artifact(job_id, "verdict")
        if verdict:
            verdict_file = LOG_DIR / "ekf-job-verdict.md"
            verdict_file.write_text(verdict)
            self._success(f"Verdict saved: {verdict_file} ({len(verdict.splitlines())} lines)")
            artifacts_downloaded += 1

        if artifacts_downloaded == 0:
            self._warn("No artifacts downloaded (job may not be complete)")

    def list_jobs(self, limit: int = 10):
        """List recent jobs"""
        try:
            response = requests.get(f"{self.api}/jobs", timeout=10)
            if response.status_code == 200:
                jobs = response.json()[:limit]
                print(f"\n{'ID':<40} {'Status':<12} {'Stage':<12} {'Title':<30}")
                print("-" * 100)
                for job in jobs:
                    job_id = job.get("job_id", "")[:36]
                    status = job.get("status", "")
                    stage = job.get("current_stage", "")
                    title = job.get("title", "")[:27]
                    print(f"{job_id:<40} {status:<12} {stage:<12} {title:<30}")
            else:
                self._error("Failed to list jobs")
        except Exception as e:
            self._error(f"Error listing jobs: {e}")

    def get_health(self):
        """Check system health"""
        try:
            response = requests.get(f"{self.api}/health", timeout=10)
            if response.status_code == 200:
                health = response.json()
                print(f"\n{'Agent':<15} {'Status':<10} {'Model':<25} {'VM':<15}")
                print("-" * 70)
                for agent, status in health.items():
                    agent_name = agent.capitalize()
                    is_healthy = "✓ OK" if status.get("healthy") else "✗ DOWN"
                    model = status.get("model", "")
                    vm_ip = status.get("vm_ip", "")
                    print(f"{agent_name:<15} {is_healthy:<10} {model:<25} {vm_ip:<15}")
            else:
                self._error("Failed to get health")
        except Exception as e:
            self._error(f"Error getting health: {e}")


def main():
    parser = argparse.ArgumentParser(
        description="Knowledge Fabric Job Manager",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Create and monitor a job
  ./ekf-job.py create --title "FastAPI Auth" --description "JWT login endpoint"

  # Monitor existing job
  ./ekf-job.py monitor abc-123

  # List recent jobs
  ./ekf-job.py list

  # Check system health
  ./ekf-job.py health

  # Download artifacts from job
  ./ekf-job.py download abc-123
        """
    )

    subparsers = parser.add_subparsers(dest="command", help="Command to run")

    # Create command
    create_parser = subparsers.add_parser("create", help="Create a new job")
    create_parser.add_argument("--title", required=True, help="Job title")
    create_parser.add_argument("--description", required=True, help="Job description")
    create_parser.add_argument("--wait", action="store_true", help="Wait for job to complete")
    create_parser.add_argument("--timeout", type=int, default=600, help="Timeout in seconds (default: 600)")

    # Monitor command
    monitor_parser = subparsers.add_parser("monitor", help="Monitor a job")
    monitor_parser.add_argument("job_id", help="Job ID to monitor")
    monitor_parser.add_argument("--timeout", type=int, default=600, help="Timeout in seconds")

    # List command
    list_parser = subparsers.add_parser("list", help="List recent jobs")
    list_parser.add_argument("--limit", type=int, default=10, help="Number of jobs to show")

    # Download command
    download_parser = subparsers.add_parser("download", help="Download job artifacts")
    download_parser.add_argument("job_id", help="Job ID")

    # Health command
    subparsers.add_parser("health", help="Check system health")

    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        return

    manager = JobManager()

    if args.command == "create":
        job_id = manager.create_job(args.title, args.description)
        if job_id and args.wait:
            print()
            success = manager.monitor_job(job_id, args.timeout)
            if success:
                print()
                manager.display_job(job_id)
                print()
                manager.download_artifacts(job_id)

    elif args.command == "monitor":
        manager.monitor_job(args.job_id, args.timeout)
        print()
        manager.display_job(args.job_id)

    elif args.command == "list":
        manager.list_jobs(args.limit)

    elif args.command == "download":
        manager.download_artifacts(args.job_id)

    elif args.command == "health":
        manager.get_health()


if __name__ == "__main__":
    main()
