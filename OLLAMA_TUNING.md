# Ollama Performance Tuning for <45s Target

## Current Bottleneck
- qwen2.5:3b (Thinker): Planning takes ~20s
- qwen2.5-coder:3b (Coder): Coding takes ~30s
- qwen2.5:1.5b (Reviewer): Reviewing takes ~25s
- Decision: Now deterministic (0s)

## Inference Parameter Tuning

### Global Settings (All VMs)

Set environment variables before running Ollama:
```bash
export OLLAMA_NUM_THREAD=4  # Match CPU cores (4 on these VMs)
export OLLAMA_LOAD_TIMEOUT=30s
export OLLAMA_KEEP_ALIVE=5m
```

### Per-Model API Parameters

For each request to `/api/generate`, include:

#### VM-27 Thinker (qwen2.5:3b)
```json
{
  "model": "qwen2.5:3b",
  "prompt": "...",
  "stream": false,
  "num_predict": 150,
  "temperature": 0.3,
  "top_p": 0.9,
  "top_k": 40,
  "num_ctx": 2048,
  "num_thread": 4
}
```

#### VM-25 Coder (qwen2.5-coder:3b)
```json
{
  "model": "qwen2.5-coder:3b",
  "prompt": "...",
  "stream": false,
  "num_predict": 300,
  "temperature": 0.1,
  "top_p": 0.9,
  "top_k": 40,
  "num_ctx": 4096,
  "num_thread": 4
}
```

#### VM-31 Reviewer (qwen2.5:1.5b)
```json
{
  "model": "qwen2.5:1.5b",
  "prompt": "...",
  "stream": false,
  "num_predict": 50,
  "temperature": 0.2,
  "top_p": 0.8,
  "top_k": 30,
  "num_ctx": 1024,
  "num_thread": 4
}
```

### Parameter Rationale

| Parameter | Purpose | Impact |
|-----------|---------|--------|
| num_predict | Max tokens to generate | Lower = faster but risks truncation |
| temperature | Response randomness | Lower = more deterministic, faster |
| top_p | Nucleus sampling threshold | Lower = faster, less diverse |
| top_k | Top-k sampling limit | Lower = faster, more focused |
| num_ctx | Context window size | Lower = faster, less memory |
| num_thread | CPU thread count | Match available cores |

### Recommended Tuning Order

1. **First Pass**: Set `temperature` lower on all models
   - Thinker: 0.3 → faster, more deterministic planning
   - Coder: 0.1 → faster, consistent code generation
   - Reviewer: 0.2 → faster, consistent validation

2. **Second Pass**: Reduce `num_predict` per stage
   - Thinker: 150 tokens (max 3 bullets)
   - Coder: 300 tokens (function body)
   - Reviewer: 50 tokens (PASS/FAIL only)

3. **Third Pass**: Reduce `num_ctx` where possible
   - Thinker: 2048 (enough for requirements + plan)
   - Coder: 4096 (needs plan + code structure)
   - Reviewer: 1024 (just review)

4. **Final Pass**: Tune `top_p` and `top_k`
   - Lower = faster inference, more deterministic

### Expected Speedups

With these settings, expect:
- Thinker: 20s → 12-15s (25% faster)
- Coder: 30s → 18-22s (25-30% faster)
- Reviewer: 25s → 8-12s (50% faster, much shorter output)
- Total: 110s → 45-50s ✓

## Implementation in Backend

Update `ollama_client.py` to pass tuning parameters:

```python
async def chat_stream(self, messages, system_prompt=None, **kwargs):
    """Stream chat with tuning parameters."""
    payload = {
        "model": self.model,
        "messages": messages if not system_prompt else [
            {"role": "system", "content": system_prompt},
            *messages
        ],
        "stream": True,
        # Performance tuning
        "num_predict": kwargs.get("num_predict", 200),
        "temperature": kwargs.get("temperature", 0.5),
        "top_p": kwargs.get("top_p", 0.9),
        "top_k": kwargs.get("top_k", 40),
        "num_ctx": kwargs.get("num_ctx", 2048),
        "num_thread": kwargs.get("num_thread", 4),
    }
```

Then in `orchestrator.py`:

```python
# In _run_stage method
stage_params = {
    "PLANNING": {"num_predict": 150, "temperature": 0.3, "num_ctx": 2048},
    "CODING": {"num_predict": 300, "temperature": 0.1, "num_ctx": 4096},
    "REVIEWING": {"num_predict": 50, "temperature": 0.2, "num_ctx": 1024},
}

async for token in client.chat_stream(
    messages, 
    agent_config.get("system_prompt"),
    **stage_params.get(stage, {})
):
```

## Testing

1. Baseline benchmark:
```bash
./scripts/benchmark-optimized.sh
```

2. Apply tuning parameters
3. Re-benchmark and compare

## Target Metrics
- [ ] Total time < 45 seconds
- [ ] PLANNING < 15 seconds
- [ ] CODING < 25 seconds
- [ ] REVIEWING < 12 seconds
- [ ] DECISION < 1 second (deterministic)

## Notes
- Keep `num_thread=4` fixed (match VM CPU count)
- Adjust `temperature` before `num_predict`
- For Reviewer, ultra-short output (PASS/FAIL) is key bottleneck solver
