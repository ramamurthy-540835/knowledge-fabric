
import { NextRequest, NextResponse } from "next/server";
import { streamOllamaGenerate } from "@/lib/ollama";
import { ChatRequest, ChatMessage, ChatResponseChunk, OllamaModel } from "@/lib/types";

export const runtime = 'nodejs'; // For streaming to work with ReadableStream

export async function POST(req: NextRequest) {
  try {
    const { messages, model }: ChatRequest = await req.json();

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: "Messages are required and must be an array." },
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

    // Convert messages for Ollama /api/chat if necessary (Ollama's /api/chat expects messages directly)
    // No specific "clean prompt" conversion needed here as it takes array of messages.

    const stream = await streamOllamaGenerate({ messages, model });

    // Stream the response as Server-Sent Events
    return new Response(stream.pipeThrough(new TextEncoderStream()), {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
      },
    });
  } catch (error: any) {
    console.error("API Error in /api/ollama/chat:", error);
    return NextResponse.json(
      { error: error.message || "An internal server error occurred." },
      { status: 500 }
    );
  }
}
