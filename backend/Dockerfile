FROM python:3.11-slim

WORKDIR /app

# Install dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy source
COPY main.py orchestrator.py nfs_store.py ollama_client.py ./

# Create NFS mount point
RUN mkdir -p /mnt/agent_workspace

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD python -c "import httpx; httpx.get('http://localhost:8000/api/health')"

ENV FASTAPI_HOST=0.0.0.0
ENV FASTAPI_PORT=8000
ENV NFS_ROOT=/mnt/agent_workspace
ENV OSSA_DIR=/app/ossa

EXPOSE 8000

CMD ["python", "main.py"]
