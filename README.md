# Local Ollama Coding Agents

This is a Next.js application designed to interact with local Ollama models for coding tasks, leveraging models like `qwen2.5-coder:7b` for implementation and `deepseek-r1:8b` for reasoning and planning. The application runs entirely locally, ensuring privacy and fast responses.

## Features

-   **Two-stage Agentic Workflow**: Use `deepseek-r1:8b` for planning and `qwen2.5-coder:7b` for code generation.
-   **Direct Code Generation**: Generate code directly with `qwen2.5-coder:7b`.
-   **Reason Only**: Get reasoning/planning from `deepseek-r1:8b`.
-   **Streaming Chat**: Real-time streaming responses from Ollama models.
-   **Model Status Monitoring**: Check the availability of required Ollama models.
-   **Clean UI**: IBM-style enterprise design for a clear user experience.

## Setup

### Prerequisites

1.  **Ollama**: Ensure Ollama is installed and running on your system as a systemd service (or equivalent).
    -   Verify it's accessible at `http://127.0.0.1:11434`.
    -   You can test this by running `curl http://127.0.0.1:11434`.

2.  **Required Models**: Pull the following models using the Ollama CLI:
    ```bash
    ollama pull qwen2.5-coder:7b
    ollama pull deepseek-r1:8b
    ```

3.  **Node.js and npm/yarn**: Ensure you have Node.js (v18.17 or later) and npm or yarn installed.

### Installation

1.  **Clone the repository (or create the project as instructed):**
    ```bash
    git clone <repository-url> local-ollama-coding-agents
    cd local-ollama-coding-agents
    ```
    *(If you're creating the project from scratch, use the `npx create-next-app` command provided.)*

2.  **Install dependencies:**
    ```bash
    npm install
    # or
    yarn install
    ```

3.  **Environment Variables**:
    Create a `.env.local` file in the project root:
    ```
    OLLAMA_URL=http://127.0.0.1:11434
    ```
    This specifies the endpoint for your local Ollama instance.

## How to Run

1.  **Start the Next.js development server:**
    ```bash
    npm run dev
    # or
    yarn dev
    ```
    The application will be accessible at `http://localhost:3000`.

2.  **Open your browser**: Navigate to `http://localhost:3000` to use the Local Ollama Coding Agents app.

## How to Test Ollama

You can test if Ollama is running and accessible from your terminal:

```bash
# Check Ollama server status
curl http://127.0.0.1:11434

# List available models
curl http://127.0.0.1:11434/api/tags

# Test a simple generation with qwen2.5-coder:7b
curl -X POST http://127.0.0.1:11434/api/generate -d '{
  "model": "qwen2.5-coder:7b",
  "prompt": "write a python function to add two numbers",
  "stream": false
}'
```

## Troubleshooting

-   **"Failed to connect to Ollama"**:
    -   Ensure Ollama is running. Check `systemctl status ollama` if using systemd.
    -   Verify the `OLLAMA_URL` in `.env.local` is correct and Ollama is listening on that address/port.
    -   Check for firewall issues blocking port `11434`.
-   **"Model not found"**:
    -   Ensure you have pulled the required models (`qwen2.2-coder:7b` and `deepseek-r1:8b`) using `ollama pull <model-name>`.
    -   The application UI will also display model availability status.
-   **Build errors**:
    -   Run `npm install` to ensure all dependencies are correctly installed.
    -   Check for TypeScript errors in your IDE and resolve them.
    -   Run `npm run build` locally to catch build-time errors.
