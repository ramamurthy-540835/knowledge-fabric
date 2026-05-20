import asyncio
import json
from typing import AsyncGenerator, Dict

from ollama_client import OllamaClient
from nfs_store import NFSStore


class Orchestrator:
    """Orchestrates the multi-stage code collaboration workflow."""

    def __init__(self, agents_config: dict, nfs_store: NFSStore):
        """
        Args:
            agents_config: Dict keyed by agent_id with {role, vm_ip, ollama_port, model, system_prompt, timeout_seconds}
            nfs_store: NFSStore instance
        """
        self.agents = agents_config
        self.store = nfs_store
        self.clients = {}
        self._init_clients()

    def _init_clients(self):
        """Initialize Ollama clients for each agent."""
        for agent_id, config in self.agents.items():
            self.clients[agent_id] = OllamaClient(
                vm_ip=config["vm_ip"],
                ollama_port=config["ollama_port"],
                model=config["model"],
                timeout=config.get("timeout_seconds", 300),
            )

    async def run_job(self, job_id: str) -> AsyncGenerator[str, None]:
        """Execute the full orchestration pipeline and stream events."""
        try:
            job = self.store.load_job(job_id)
            if not job:
                yield json.dumps({"type": "error", "message": "Job not found"})
                return

            # PLANNING stage
            async for event in self._run_stage(job_id, "PLANNING", "thinker", job["description"]):
                yield event

            # Check if job was halted
            job = self.store.load_job(job_id)
            if job["status"] == "FAILED":
                return

            # CODING stage
            plan = self.store.read_artifact(job["artifacts"]["plan"])
            async for event in self._run_stage(job_id, "CODING", "coder", plan):
                yield event

            job = self.store.load_job(job_id)
            if job["status"] == "FAILED":
                return

            # REVIEWING stage
            code = self.store.read_artifact(job["artifacts"]["code"])
            review_prompt = f"Plan:\n{plan}\n\nCode:\n{code}"
            async for event in self._run_stage(job_id, "REVIEWING", "reviewer", review_prompt):
                yield event

            job = self.store.load_job(job_id)
            if job["status"] == "FAILED":
                return

            # DECISION stage: Deterministic logic (no LLM call needed)
            review = self.store.read_artifact(job["artifacts"]["review"])
            if review.strip().upper().startswith("PASS"):
                verdict = "ACCEPT: Code review passed. Ready to merge."
            else:
                verdict = f"FIX_REQUIRED: {review}"

            self.store.write_artifact(job_id, "verdict", verdict)
            self.store.update_stage(job_id, "DECISION", completed=True)
            yield json.dumps({"type": "stage", "stage": "DECISION"})
            yield json.dumps({"type": "stage_complete", "stage": "DECISION"})

            # Mark complete
            self.store.mark_complete(job_id)
            yield json.dumps({"type": "stage", "stage": "COMPLETE"})

        except Exception as e:
            self.store.set_error(job_id, str(e))
            yield json.dumps({"type": "error", "message": str(e)})

    async def _run_stage(self, job_id: str, stage: str, agent_id: str, prompt: str) -> str:
        """Execute a single stage and stream tokens."""
        self.store.update_stage(job_id, stage, started=True)
        yield json.dumps({"type": "stage", "stage": stage, "agent": agent_id})

        agent_config = self.agents[agent_id]
        client = self.clients[agent_id]
        full_response = ""

        # Performance tuning parameters per stage
        tuning_params = {
            "PLANNING": {"num_predict": 150, "temperature": 0.3, "top_p": 0.9, "num_ctx": 2048},
            "CODING": {"num_predict": 300, "temperature": 0.1, "top_p": 0.9, "num_ctx": 4096},
            "REVIEWING": {"num_predict": 50, "temperature": 0.2, "top_p": 0.8, "num_ctx": 1024},
        }
        stage_tuning = tuning_params.get(stage, {})

        try:
            messages = [{"role": "user", "content": prompt}]
            async for token in client.chat_stream(messages, agent_config.get("system_prompt"), **stage_tuning):
                full_response += token
                yield json.dumps({"type": "token", "token": token})
                self.store.append_log(job_id, token)

            # Parse artifacts based on stage
            if stage == "PLANNING":
                self.store.write_artifact(job_id, "plan", full_response)
            elif stage == "CODING":
                # Extract code from response (looking for ---FILE: ... ---END FILE--- blocks)
                code = self._extract_code(full_response)
                self.store.write_artifact(job_id, "code", code)
            elif stage == "REVIEWING":
                self.store.write_artifact(job_id, "review", full_response)
                # Check for VERDICT marker
                if "VERDICT: PASS" in full_response:
                    pass  # Continue to DECISION
                elif "VERDICT: FAIL" in full_response:
                    pass  # Continue to DECISION with context
            elif stage == "DECISION":
                self.store.write_artifact(job_id, "verdict", full_response)

            self.store.update_stage(job_id, stage, completed=True)
            yield json.dumps({"type": "stage_complete", "stage": stage})

        except Exception as e:
            self.store.set_error(job_id, f"Stage {stage} failed: {e}")
            yield json.dumps({"type": "error", "message": f"Stage {stage} failed: {e}"})

    @staticmethod
    def _extract_code(response: str) -> str:
        """Extract code from response with ---FILE: ... ---END FILE--- markers."""
        code_blocks = []
        lines = response.split("\n")
        i = 0
        while i < len(lines):
            if lines[i].startswith("---FILE:"):
                # Found a code block
                filename = lines[i].replace("---FILE:", "").strip()
                i += 1
                block = []
                while i < len(lines) and not lines[i].startswith("---END FILE---"):
                    block.append(lines[i])
                    i += 1
                code_blocks.append(("\n".join(block)).strip())
                i += 1  # Skip ---END FILE---
            else:
                i += 1

        # If no marked blocks, return as-is (fallback)
        if not code_blocks:
            return response

        return "\n\n".join(code_blocks)

    async def resume_job(self, job_id: str) -> AsyncGenerator[str, None]:
        """Resume a job from its last persisted stage."""
        job = self.store.load_job(job_id)
        if not job:
            yield json.dumps({"type": "error", "message": "Job not found"})
            return

        current_stage = job["current_stage"]

        # If already complete or failed, don't resume
        if current_stage in ["COMPLETE", "FAILED"]:
            yield json.dumps({"type": "info", "message": f"Job already {current_stage}"})
            return

        # Resume from next stage after current
        stages = ["QUEUED", "PLANNING", "CODING", "REVIEWING", "DECISION", "COMPLETE"]
        try:
            idx = stages.index(current_stage)
            if idx < len(stages) - 1:
                # Run from the next stage onwards
                async for event in self.run_job(job_id):
                    yield event
        except Exception as e:
            self.store.set_error(job_id, str(e))
            yield json.dumps({"type": "error", "message": str(e)})
