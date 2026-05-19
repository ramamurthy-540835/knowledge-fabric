
import { NextRequest, NextResponse } from "next/server";
import { callOllamaGenerate } from "@/lib/ollama";
import { ReasonCodeRequest, ReasonCodeResponse } from "@/lib/types";

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  const PLANNER_MODEL = "deepseek-r1:8b";
  const CODER_MODEL = "qwen2.5-coder:7b";

  try {
    const { prompt }: ReasonCodeRequest = await req.json();

    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json(
        { error: "Prompt is required and must be a string." },
        { status: 400 }
      );
    }

    // Step 1: Call DeepSeek for planning
    const plannerPrompt = `Analyze this coding task and produce a concise implementation plan. Do not write full code.
    
    Coding Task:
    ${prompt}`;

    const planResponse = await callOllamaGenerate({
      prompt: plannerPrompt,
      model: PLANNER_MODEL,
      mode: "reason",
      stream: false,
    });

    if (planResponse.error) {
      return NextResponse.json(
        { error: `Planner model error: ${planResponse.error}` },
        { status: 500 }
      );
    }

    const plan = planResponse.response;

    // Step 2: Call Qwen for coding, using the original request and DeepSeek's plan
    const coderPrompt = `Here is a coding task and an implementation plan. Write the code according to the plan.
    
    Coding Task:
    ${prompt}
    
    Implementation Plan:
    ${plan}`;

    const codeResponse = await callOllamaGenerate({
      prompt: coderPrompt,
      model: CODER_MODEL,
      mode: "code",
      stream: false,
    });

    if (codeResponse.error) {
      return NextResponse.json(
        { error: `Coder model error: ${codeResponse.error}` },
        { status: 500 }
      );
    }

    const code = codeResponse.response;
    const durationMs = Date.now() - startTime;

    return NextResponse.json<ReasonCodeResponse>({
      plan,
      code,
      plannerModel: PLANNER_MODEL,
      coderModel: CODER_MODEL,
      durationMs,
    });
  } catch (error: any) {
    console.error("API Error in /api/ollama/reason-code:", error);
    return NextResponse.json(
      { error: error.message || "An internal server error occurred." },
      { status: 500 }
    );
  }
}
