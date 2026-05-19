
import { NextRequest, NextResponse } from "next/server";
import { callOllamaGenerate } from "@/lib/ollama";
import { GenerateRequest, GenerateResponse, OllamaModel, CodeGenMode } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const { prompt, model, mode, stream }: GenerateRequest = await req.json();

    // Basic validation
    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json(
        { error: "Prompt is required and must be a string." },
        { status: 400 }
      );
    }
    if (!model || typeof model !== "string") {
      return NextResponse.json(
        { error: "Model is required and must be a string." },
        { status: 400 }
      );
    }
    if (!["qwen2.5-coder:7b", "deepseek-r1:8b"].includes(model as OllamaModel)) {
      return NextResponse.json(
        { error: `Invalid model: ${model}. Must be 'qwen2.5-coder:7b' or 'deepseek-r1:8b'.` },
        { status: 400 }
      );
    }
    if (!mode || !["code", "reason"].includes(mode)) {
      return NextResponse.json(
        { error: `Invalid mode: ${mode}. Must be 'code' or 'reason'.` },
        { status: 400 }
      );
    }

    const response = await callOllamaGenerate({ prompt, model, mode, stream: false });

    if (response.error) {
      return NextResponse.json({ error: response.error }, { status: 500 });
    }

    return NextResponse.json<GenerateResponse>(response);
  } catch (error: any) {
    console.error("API Error in /api/ollama/code-gen:", error);
    return NextResponse.json(
      { error: error.message || "An internal server error occurred." },
      { status: 500 }
    );
  }
}
