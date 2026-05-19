
export type OllamaModel = "qwen2.5-coder:7b" | "deepseek-r1:8b" | string; // Allow string for potential other models

export type CodeGenMode = "code" | "reason";

export interface GenerateRequest {
  prompt: string;
  model: OllamaModel;
  mode: CodeGenMode;
  stream?: boolean;
}

export interface GenerateResponse {
  response: string;
  model: OllamaModel;
  mode: CodeGenMode;
  durationMs: number;
  tokens?: number; // Ollama's /api/generate doesn't always return tokens easily in one shot
  error?: string;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  model: OllamaModel;
}

export interface ChatResponseChunk {
  content: string;
  model: OllamaModel;
  done: boolean;
  error?: string;
  totalDuration?: number;
  loadDuration?: number;
  promptEvalCount?: number;
  promptEvalDuration?: number;
  evalCount?: number;
  evalDuration?: number;
}

export interface ReasonCodeRequest {
  prompt: string;
}

export interface ReasonCodeResponse {
  plan: string;
  code: string;
  plannerModel: OllamaModel;
  coderModel: OllamaModel;
  durationMs: number;
  error?: string;
}

export interface ModelInfo {
  name: string;
  model: string;
  modified_at: string;
  size: number;
  digest: string;
  details: {
    format: string;
    family: string;
    families: string[];
    parameter_size: string;
    quantization_level: string;
  };
}

export interface OllamaListModelsResponse {
  models: ModelInfo[];
}

export interface ModelStatus {
  name: OllamaModel;
  available: boolean;
  details?: ModelInfo["details"];
  error?: string;
}
