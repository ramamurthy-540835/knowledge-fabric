
import { NextRequest, NextResponse } from "next/server";
import { getOllamaModels } from "@/lib/ollama";

export async function GET(req: NextRequest) {
  try {
    const models = await getOllamaModels();
    return NextResponse.json(models);
  } catch (error: any) {
    console.error("API Error in /api/ollama/models:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch Ollama models." },
      { status: 500 }
    );
  }
}
