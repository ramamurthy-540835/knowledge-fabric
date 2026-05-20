import httpx
from typing import AsyncGenerator


class OllamaClient:
    """HTTP client for Ollama with streaming support."""

    def __init__(self, vm_ip: str, ollama_port: int, model: str, timeout: int = 300):
        self.base_url = f"http://{vm_ip}:{ollama_port}"
        self.model = model
        self.timeout = httpx.Timeout(timeout, connect=10.0)

    async def health(self) -> bool:
        """Check if Ollama endpoint is healthy."""
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(f"{self.base_url}/api/tags")
                return resp.status_code == 200
        except Exception:
            return False

    async def chat_stream(self, messages: list, system_prompt: str = None, **tuning) -> AsyncGenerator[str, None]:
        """Stream chat completion from Ollama with optional tuning parameters.

        Args:
            messages: List of {role, content} dicts
            system_prompt: Optional system message prepended
            **tuning: Optional inference parameters (num_predict, temperature, top_p, top_k, num_ctx, num_thread)

        Yields:
            Token strings as they arrive
        """
        if system_prompt:
            messages = [{"role": "system", "content": system_prompt}] + messages

        payload = {
            "model": self.model,
            "messages": messages,
            "stream": True,
        }

        # Add performance tuning parameters if provided
        if tuning:
            payload.update(tuning)

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                async with client.stream(
                    "POST",
                    f"{self.base_url}/api/chat",
                    json=payload,
                ) as response:
                    if response.status_code != 200:
                        raise Exception(f"Ollama error {response.status_code}")

                    async for line in response.aiter_lines():
                        if line.strip():
                            import json
                            try:
                                chunk = json.loads(line)
                                if "message" in chunk and "content" in chunk["message"]:
                                    yield chunk["message"]["content"]
                            except json.JSONDecodeError:
                                pass
        except httpx.TimeoutException:
            raise Exception(f"Ollama timeout after {self.timeout.timeout}s")
        except Exception as e:
            raise Exception(f"Ollama streaming failed: {e}")

    async def chat(self, messages: list, system_prompt: str = None) -> str:
        """Non-streaming chat completion (for quick calls)."""
        full_response = ""
        async for token in self.chat_stream(messages, system_prompt):
            full_response += token
        return full_response
