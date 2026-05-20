"use client";

import { useEffect, useState } from "react";
import { apiClient, Job } from "@/lib/api";
import { subscribeToJobStream, StreamEvent } from "@/lib/sse";
import { StageCard } from "./StageCard";
import { ArtifactViewer } from "./ArtifactViewer";

interface TimelineProps {
  jobId: string;
  initialJob: Job;
}

interface StageState {
  logs: string[];
  startTime?: Date;
  endTime?: Date;
  artifactPath?: string;
}

const stageMetadata: Record<string, { agent: string; vm: string; model: string }> = {
  PLANNING: { agent: "Thinker", vm: "10.100.15.27", model: "deepseek-r1:8b" },
  CODING: { agent: "Coder", vm: "10.100.15.25", model: "qwen2.5-coder:7b" },
  REVIEWING: { agent: "Reviewer", vm: "10.100.15.31", model: "qwen2.5:3b" },
  DECISION: { agent: "Thinker", vm: "10.100.15.27", model: "deepseek-r1:8b" },
};

export function Timeline({ jobId, initialJob }: TimelineProps) {
  const [job, setJob] = useState(initialJob);
  const [stageStates, setStageStates] = useState<Record<string, StageState>>({
    QUEUED: { logs: [] },
    PLANNING: { logs: [] },
    CODING: { logs: [] },
    REVIEWING: { logs: [] },
    DECISION: { logs: [] },
    COMPLETE: { logs: [] },
  });
  const [verdict, setVerdict] = useState<string | undefined>();
  const [isStreaming, setIsStreaming] = useState(false);

  // Connect to SSE stream
  useEffect(() => {
    const unsubscribe = subscribeToJobStream(
      jobId,
      (event: StreamEvent) => {
        if (event.type === "stage") {
          setStageStates((prev) => ({
            ...prev,
            [event.stage!]: {
              ...prev[event.stage!],
              logs: [],
              startTime: new Date(),
            },
          }));
        } else if (event.type === "token") {
          setStageStates((prev) => ({
            ...prev,
            [job.current_stage]: {
              ...prev[job.current_stage],
              logs: [...(prev[job.current_stage]?.logs || []), event.token || ""],
            },
          }));
        } else if (event.type === "artifact") {
          setStageStates((prev) => ({
            ...prev,
            [event.stage!]: {
              ...prev[event.stage!],
              artifactPath: event.path,
            },
          }));
        } else if (event.type === "verdict") {
          setVerdict(event.verdict);
        } else if (event.type === "error") {
          console.error("Stream error:", event.message);
        }
      },
      (error) => {
        console.error("SSE error:", error);
        setIsStreaming(false);
      },
      () => {
        setIsStreaming(false);
      }
    );

    setIsStreaming(true);

    return unsubscribe;
  }, [jobId]);

  // Poll for job updates
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const updated = await apiClient.getJob(jobId);
        setJob(updated);

        // Update stage state from job data
        updated.logs?.forEach((log) => {
          // Logs are already handled by SSE
        });
      } catch (error) {
        console.error("Failed to poll job:", error);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [jobId]);

  function getElapsedTime(startTime?: Date, endTime?: Date): string {
    if (!startTime) return "-";
    const end = endTime || new Date();
    const diffMs = end.getTime() - startTime.getTime();
    const diffSecs = Math.floor(diffMs / 1000);
    if (diffSecs < 60) return `${diffSecs}s`;
    const diffMins = Math.floor(diffSecs / 60);
    if (diffMins < 60) return `${diffMins}m ${diffSecs % 60}s`;
    const diffHours = Math.floor(diffMins / 60);
    return `${diffHours}h ${diffMins % 60}m`;
  }

  const stages = ["QUEUED", "PLANNING", "CODING", "REVIEWING", "DECISION", "COMPLETE"];
  const currentIdx = stages.indexOf(job.current_stage);

  async function handleRerun() {
    const fixContext = verdict ? `Previous verdict: ${verdict}` : "";
    try {
      const result = await apiClient.createJob({
        title: `${job.title} (re-run with fix)`,
        description: `${job.description}\n\n${fixContext}`,
      });
      window.location.href = `/jobs/${result.job_id}`;
    } catch (err) {
      alert(`Failed to create job: ${err instanceof Error ? err.message : "Unknown error"}`);
    }
  }

  return (
    <div className="space-y-8">
      {/* Status bar */}
      <div className="p-4 bg-slate-900 border border-slate-800 rounded flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-slate-300">Status</p>
          <p className="text-lg font-semibold text-slate-50 mt-1">{job.status}</p>
        </div>
        <div className="text-right">
          {isStreaming && (
            <div className="flex items-center gap-2 text-sm text-blue-400">
              <div className="w-2 h-2 bg-blue-400 rounded-full animate-pulse" />
              Live
            </div>
          )}
          {job.error && <div className="text-sm text-red-400 font-medium">{job.error}</div>}
        </div>
      </div>

      {/* Timeline */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">
          Pipeline
        </h2>
        <div className="grid gap-4">
          {stages.map((stage, idx) => {
            const isActive = stage === job.current_stage;
            const isCompleted = idx < currentIdx;
            const metadata = stageMetadata[stage];
            const stageState = stageStates[stage];

            return (
              <StageCard
                key={stage}
                stage={stage}
                agent={metadata?.agent || "System"}
                vmIp={metadata?.vm || "N/A"}
                model={metadata?.model || "N/A"}
                isActive={isActive}
                isCompleted={isCompleted}
                elapsedTime={getElapsedTime(
                  stageState?.startTime,
                  stageState?.endTime
                )}
                logs={stageState?.logs || []}
                artifactPath={stageState?.artifactPath}
              />
            );
          })}
        </div>
      </div>

      {/* Artifacts */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">
          Artifacts
        </h2>
        <ArtifactViewer
          jobId={jobId}
          verdict={verdict}
          onRerun={verdict?.includes("FIX") ? handleRerun : undefined}
        />
      </div>
    </div>
  );
}
