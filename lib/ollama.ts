
import {
  GenerateRequest,
  GenerateResponse,
  ChatRequest,
  ChatResponseChunk,
  OllamaModel,
  OllamaListModelsResponse,
  ModelStatus,
  ModelInfo,
} from "./types";

const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
const TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

// Helper to fetch with timeout
async function fetchWithTimeout(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  const { signal, ...rest } = options;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal, ...rest });
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error(`Ollama request timed out after ${TIMEOUT_MS / 1000} seconds.`);
    }
    throw error;
  }
}

export async function callOllamaGenerate(
  req: GenerateRequest
): Promise<GenerateResponse> {
  const startTime = Date.now();
  try {
    const ollamaRequestBody = {
      model: req.model,
      prompt: req.prompt,
      stream: false,
    };

    const response = await fetchWithTimeout(`${OLLAMA_URL}/api/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(ollamaRequestBody),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Ollama API error: ${response.status} ${response.statusText} - ${errorText}`
      );
    }

    const data = await response.json();
    const durationMs = Date.now() - startTime;

    return {
      response: data.response,
      model: req.model,
      mode: req.mode,
      durationMs: durationMs,
      tokens: data.eval_count, // Or prompt_eval_count + eval_count if available
    };
  } catch (error: any) {
    console.error("Error calling Ollama generate API:", error);
    return {
      response: "",
      model: req.model,
      mode: req.mode,
      durationMs: Date.now() - startTime,
      error: error.message || "An unknown error occurred.",
    };
  }
}

export async function streamOllamaGenerate(
  req: ChatRequest
): Promise<ReadableStream<ChatResponseChunk>> {
  try {
    const ollamaRequestBody = {
      model: req.model,
      messages: req.messages,
      stream: true,
    };

    const response = await fetchWithTimeout(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(ollamaRequestBody),
    });

    if (!response.ok || !response.body) {
      const errorText = await response.text();
      throw new Error(
        `Ollama chat API error: ${response.status} ${response.statusText} - ${errorText}`
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    return new ReadableStream({
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            return;
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || ""; // Keep incomplete line in buffer

          for (const line of lines) {
            if (line.trim() === "") continue;
            try {
              const json = JSON.parse(line);
              if (json.done) {
                controller.enqueue({
                  content: "",
                  model: req.model,
                  done: true,
                  totalDuration: json.total_duration,
                  loadDuration: json.load_duration,
                  promptEvalCount: json.prompt_eval_count,
                  promptEvalDuration: json.prompt_eval_duration,
                  evalCount: json.eval_count,
                  evalDuration: json.eval_duration,
                });
              } else if (json.message) {
                controller.enqueue({
                  content: json.message.content,
                  model: req.model,
                  done: false,
                });
              } else if (json.error) {
                controller.enqueue({
                  content: "",
                  model: req.model,
                  done: true,
                  error: json.error,
                });
              }
            } catch (parseError: any) {
              console.warn("Malformed JSON from Ollama:", line, parseError);
              controller.enqueue({
                content: "",
                model: req.model,
                done: false,
                error: `Malformed JSON chunk from Ollama: ${parseError.message}`,
              });
            }
          }
        } catch (error: any) {
          console.error("Error pulling from stream:", error);
          controller.enqueue({
            content: "",
            model: req.model,
            done: true,
            error: error.message || "Stream error occurred.",
          });
          controller.error(error); // Signal error to the stream consumer
        }
      },
    });
  } catch (error: any) {
    console.error("Error setting up Ollama stream:", error);
    throw new Error(`Failed to establish stream: ${error.message}`);
  }
}

export async function getOllamaModels(): Promise<ModelStatus[]> {
  const desiredModels: OllamaModel[] = [
    "qwen2.5-coder:7b",
    "deepseek-r1:8b",
  ];
  const modelStatuses: ModelStatus[] = desiredModels.map((name) => ({
    name,
    available: false,
  }));

  try {
    const response = await fetchWithTimeout(`${OLLAMA_URL}/api/tags`);
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Ollama API error: ${response.status} ${response.statusText} - ${errorText}`
      );
    }
    const data: OllamaListModelsResponse = await response.json();

    for (const status of modelStatuses) {
      const foundModel = data.models.find((m) => m.name === status.name);
      if (foundModel) {
        status.available = true;
        status.details = foundModel.details;
      } else {
        status.error = `Model '${status.name}' not found. Please pull it (e.g., 'ollama pull ${status.name}').`;
      }
    }
  } catch (error: any) {
    console.error("Error fetching Ollama models:", error);
    for (const status of modelStatuses) {
      status.error = `Failed to connect to Ollama: ${error.message}`;
    }
  }
  return modelStatuses;
}

export function validateModel(model: OllamaModel): boolean {
  const allowedModels: OllamaModel[] = [
    "qwen2.5-coder:7b",
    "deepseek-r1:8b",
  ];
  return allowedModels.includes(model);
}
