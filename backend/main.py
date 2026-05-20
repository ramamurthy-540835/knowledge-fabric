import asyncio
import json
import os
import uuid
from pathlib import Path
from typing import AsyncGenerator

import yaml
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from dotenv import load_dotenv

from nfs_store import NFSStore
from orchestrator import Orchestrator

# Load .env file
load_dotenv(Path(__file__).parent.parent / ".env")

# Configuration
NFS_ROOT = os.getenv("NFS_ROOT", "/mnt/agent_workspace")
OSSA_DIR = os.getenv("OSSA_DIR", "/mnt/shared/projects/knowledge_fabrics/ossa")

# Initialize NFS store and orchestrator
store = NFSStore(NFS_ROOT)


def load_agent_configs() -> dict:
    """Load OSSA YAML manifests into a dict keyed by agent_id."""
    configs = {}
    ossa_path = Path(OSSA_DIR)
    for yaml_file in ossa_path.glob("*.yaml"):
        try:
            with open(yaml_file) as f:
                config = yaml.safe_load(f)
                agent_id = config.get("agent_id")
                if agent_id:
                    configs[agent_id] = config
        except Exception as e:
            print(f"Warning: Failed to load {yaml_file}: {e}")
    return configs


agents_config = load_agent_configs()
orchestrator = Orchestrator(agents_config, store)

# FastAPI app
app = FastAPI(title="Knowledge Fabric Orchestrator", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Request/Response models
class JobRequest(BaseModel):
    title: str
    description: str


class JobResponse(BaseModel):
    job_id: str
    status: str
    created_at: str


# Background task tracking (for graceful shutdown)
running_tasks = {}


@app.on_event("startup")
async def startup():
    """Startup event: fail fast if NFS or Ollama unreachable."""
    print(f"NFS_ROOT: {NFS_ROOT}")
    print(f"OSSA_DIR: {OSSA_DIR}")
    print(f"Loaded agents: {list(agents_config.keys())}")

    # Check NFS writability
    print("\nChecking NFS writability...")
    try:
        test_file = Path(NFS_ROOT) / ".startup-check"
        test_file.write_text("ok")
        test_file.unlink()
        print("✓ NFS is writable")
    except Exception as e:
        print(f"✗ NFS is not writable: {e}")
        raise RuntimeError(f"NFS write check failed: {e}")

    # Check Ollama reachability
    print("\nChecking Ollama endpoints...")
    import httpx

    all_healthy = True
    for agent_id, config in agents_config.items():
        try:
            from ollama_client import OllamaClient

            client = OllamaClient(
                vm_ip=config["vm_ip"],
                ollama_port=config["ollama_port"],
                model=config["model"],
                timeout=5,
            )
            healthy = await client.health()
            if healthy:
                print(
                    f"✓ {agent_id} ({config['vm_ip']}:{config['ollama_port']}) is healthy"
                )
            else:
                print(f"✗ {agent_id} ({config['vm_ip']}:{config['ollama_port']}) is down")
                all_healthy = False
        except Exception as e:
            print(f"✗ {agent_id} ({config['vm_ip']}:{config['ollama_port']}) error: {e}")
            all_healthy = False

    if not all_healthy:
        raise RuntimeError("One or more Ollama endpoints are unreachable")

    print("\n✓ All health checks passed")


@app.post("/api/jobs")
async def create_job(req: JobRequest) -> JobResponse:
    """Create a new job and kick off orchestration."""
    job_id = str(uuid.uuid4())
    store.create_job(job_id, req.title, req.description)

    # Start orchestration in background
    task = asyncio.create_task(run_orchestration(job_id))
    running_tasks[job_id] = task

    job = store.load_job(job_id)
    return JobResponse(
        job_id=job_id,
        status=job["status"],
        created_at=job["created_at"],
    )


@app.get("/api/jobs")
async def list_jobs() -> list:
    """List all jobs from NFS."""
    return store.list_jobs()


@app.get("/api/jobs/{job_id}")
async def get_job(job_id: str) -> dict:
    """Get job status and artifact metadata."""
    job = store.load_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@app.get("/api/jobs/{job_id}/stream")
async def stream_job(job_id: str) -> StreamingResponse:
    """SSE stream of job progress (plan, code, review, verdict)."""

    async def event_generator() -> AsyncGenerator[str, None]:
        """Generate SSE events from the orchestration stream."""
        # Check if job exists
        job = store.load_job(job_id)
        if not job:
            yield f"data: {json.dumps({'type': 'error', 'message': 'Job not found'})}\n\n"
            return

        # Resume from last stage if needed
        async for event in orchestrator.resume_job(job_id):
            yield f"data: {event}\n\n"
            await asyncio.sleep(0.01)  # Small delay to allow client to process

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.get("/api/jobs/{job_id}/artifact/{name}")
async def get_artifact(job_id: str, name: str) -> dict:
    """Return artifact file contents."""
    job = store.load_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    if name not in job["artifacts"] or not job["artifacts"][name]:
        raise HTTPException(status_code=404, detail=f"Artifact '{name}' not found")

    artifact_path = job["artifacts"][name]
    content = store.read_artifact(artifact_path)
    if not content:
        raise HTTPException(status_code=404, detail="Artifact file not found")

    return {
        "job_id": job_id,
        "artifact": name,
        "path": artifact_path,
        "content": content,
    }


@app.get("/api/health")
async def health_check() -> dict:
    """Ping each Ollama endpoint and return per-node status."""
    status = {}

    for agent_id, config in agents_config.items():
        try:
            from ollama_client import OllamaClient

            client = OllamaClient(
                vm_ip=config["vm_ip"],
                ollama_port=config["ollama_port"],
                model=config["model"],
            )
            healthy = await client.health()
            status[agent_id] = {
                "healthy": healthy,
                "role": config.get("role"),
                "vm_ip": config["vm_ip"],
                "model": config["model"],
            }
        except Exception as e:
            status[agent_id] = {
                "healthy": False,
                "role": config.get("role"),
                "vm_ip": config["vm_ip"],
                "model": config["model"],
                "error": str(e),
            }

    return status


# Helper function
async def run_orchestration(job_id: str) -> None:
    """Run the orchestration pipeline."""
    try:
        async for event in orchestrator.run_job(job_id):
            # Events are already logged via store.append_log
            pass
    except Exception as e:
        store.set_error(job_id, str(e))
    finally:
        if job_id in running_tasks:
            del running_tasks[job_id]


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("FASTAPI_PORT", 8000))
    host = os.getenv("FASTAPI_HOST", "0.0.0.0")
    uvicorn.run(app, host=host, port=port)
