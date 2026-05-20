"use client";

import { useEffect, useState, useRef } from "react";
import { apiClient, Job } from "@/lib/api";

interface JobTimelineProps {
  jobId: string;
  initialJob: Job;
}

interface TimelineEvent {
  type: "stage" | "token" | "stage_complete" | "error" | "info";
  stage?: string;
  agent?: string;
  token?: string;
  message?: string;
}

const stages = ["QUEUED", "PLANNING", "CODING", "REVIEWING", "DECISION", "COMPLETE"];

const stageDetails: Record<string, { agent: string; icon: string; color: string }> = {
  PLANNING: { agent: "Thinker", icon: "💭", color: "text-blue-400" },
  CODING: { agent: "Coder", icon: "💻", color: "text-purple-400" },
  REVIEWING: { agent: "Reviewer", icon: "👀", color: "text-orange-400" },
  DECISION: { agent: "Thinker", icon: "✅", color: "text-green-400" },
  COMPLETE: { agent: "System", icon: "🎉", color: "text-emerald-400" },
};

export function JobTimeline({ jobId, initialJob }: JobTimelineProps) {
  const [job, setJob] = useState(initialJob);
  const [tokenBuffer, setTokenBuffer] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    // Connect to SSE stream
    const eventSource = new EventSource(`http://localhost:8000/api/jobs/${jobId}/stream`);
    eventSourceRef.current = eventSource;
    setIsStreaming(true);

    eventSource.onmessage = (event) => {
      try {
        const data: TimelineEvent = JSON.parse(event.data);

        if (data.type === "stage") {
          setTokenBuffer("");
          // Optionally reload job here
        } else if (data.type === "token") {
          setTokenBuffer((prev) => prev + (data.token || ""));
        } else if (data.type === "error") {
          console.error("Stream error:", data.message);
        }
      } catch (e) {
        console.error("Failed to parse event:", e);
      }
    };

    eventSource.onerror = () => {
      setIsStreaming(false);
      eventSource.close();
    };

    return () => {
      eventSource.close();
    };
  }, [jobId]);

  // Poll for job updates every 2 seconds
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const updated = await apiClient.getJob(jobId);
        setJob(updated);
      } catch (error) {
        console.error("Failed to poll job:", error);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [jobId]);

  return (
    <div className="space-y-8">
      {/* Timeline */}
      <div className="space-y-4">
        {stages.map((stage) => {
          const stageIdx = stages.indexOf(stage);
          const currentIdx = stages.indexOf(job.current_stage);
          const completed = stageIdx < currentIdx;
          const active = stage === job.current_stage;
          const details = stageDetails[stage];

          return (
            <div key={stage} className="flex gap-4">
              {/* Dot */}
              <div className="flex flex-col items-center">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg ${
                    completed
                      ? "bg-emerald-900 text-emerald-200"
                      : active
                        ? "bg-blue-900 text-blue-200 animate-pulse"
                        : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {details?.icon || "○"}
                </div>
                {stageIdx < stages.length - 1 && (
                  <div
                    className={`w-1 h-12 mt-2 ${
                      completed ? "bg-emerald-900" : "bg-slate-800"
                    }`}
                  />
                )}
              </div>

              {/* Content */}
              <div className="flex-1 pt-1">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-50 uppercase tracking-wide">
                      {stage}
                    </h3>
                    {details && (
                      <p className={`text-xs mt-1 ${details.color}`}>
                        {details.agent}
                      </p>
                    )}
                  </div>
                  {job.stages[stage]?.started_at && (
                    <div className="text-xs text-slate-500">
                      {new Date(job.stages[stage].started_at!).toLocaleTimeString()}
                    </div>
                  )}
                </div>

                {/* Active stage output */}
                {active && stage !== "QUEUED" && (
                  <div className="mt-3 p-3 bg-slate-900 border border-slate-800 rounded text-xs text-slate-300 font-mono whitespace-pre-wrap max-h-64 overflow-y-auto">
                    {tokenBuffer || (
                      <span className="text-slate-600 italic">Waiting...</span>
                    )}
                  </div>
                )}

                {/* Completed stage - show artifact */}
                {completed && (
                  <ArtifactViewer
                    jobId={jobId}
                    stage={stage}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Status indicator */}
      <div className="mt-8 p-4 bg-slate-900 border border-slate-800 rounded">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-slate-300">Status</p>
            <p className="text-lg font-semibold text-slate-50 mt-1">
              {job.status}
            </p>
          </div>
          <div className="text-right">
            {isStreaming && (
              <div className="inline-block">
                <div className="flex items-center gap-2 text-sm text-blue-400">
                  <div className="w-2 h-2 bg-blue-400 rounded-full animate-pulse" />
                  Live
                </div>
              </div>
            )}
            {job.error && (
              <div className="text-sm text-red-400 font-medium">{job.error}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ArtifactViewer({
  jobId,
  stage,
}: {
  jobId: string;
  stage: string;
}) {
  const [artifact, setArtifact] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const artifactMap: Record<string, string> = {
    PLANNING: "plan",
    CODING: "code",
    REVIEWING: "review",
    DECISION: "verdict",
  };

  useEffect(() => {
    const artifactName = artifactMap[stage];
    if (!artifactName) {
      setLoading(false);
      return;
    }

    async function load() {
      try {
        const content = await apiClient.getArtifact(jobId, artifactName);
        setArtifact(content);
      } catch (err) {
        setError(`Failed to load artifact: ${err instanceof Error ? err.message : "Unknown error"}`);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [jobId, stage]);

  if (loading) return null;
  if (error || !artifact) return null;

  return (
    <div className="mt-3 p-3 bg-slate-900 border border-slate-700 rounded text-xs text-slate-300 font-mono whitespace-pre-wrap max-h-64 overflow-y-auto">
      {artifact}
    </div>
  );
}
