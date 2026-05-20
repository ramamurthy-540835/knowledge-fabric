"use client";

interface StageCardProps {
  stage: string;
  agent: string;
  vmIp: string;
  model: string;
  isActive: boolean;
  isCompleted: boolean;
  elapsedTime: string;
  logs: string[];
  artifactPath?: string;
  onArtifactClick?: () => void;
}

export function StageCard({
  stage,
  agent,
  vmIp,
  model,
  isActive,
  isCompleted,
  elapsedTime,
  logs,
  artifactPath,
  onArtifactClick,
}: StageCardProps) {
  const stageColors = {
    QUEUED: "border-slate-700 bg-slate-800",
    PLANNING: "border-blue-700 bg-blue-900",
    CODING: "border-purple-700 bg-purple-900",
    REVIEWING: "border-orange-700 bg-orange-900",
    DECISION: "border-green-700 bg-green-900",
    COMPLETE: "border-emerald-700 bg-emerald-900",
  };

  const stageEmoji = {
    QUEUED: "⏳",
    PLANNING: "💭",
    CODING: "💻",
    REVIEWING: "👀",
    DECISION: "✅",
    COMPLETE: "🎉",
  };

  const bgColor = stageColors[stage as keyof typeof stageColors] || stageColors.QUEUED;

  return (
    <div
      className={`border rounded-lg p-4 transition-all ${
        isActive ? `${bgColor} ring-2 ring-slate-400` : bgColor
      } ${isCompleted ? "opacity-70" : ""}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xl">{stageEmoji[stage as keyof typeof stageEmoji]}</span>
            <h3 className="text-sm font-semibold text-slate-50 uppercase tracking-wide">
              {stage}
            </h3>
            {isActive && (
              <span className="ml-auto inline-block w-2 h-2 bg-blue-400 rounded-full animate-pulse" />
            )}
          </div>
          <p className="text-xs text-slate-300">{agent}</p>
          <p className="text-xs text-slate-400 mt-1">
            {vmIp} · {model}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs font-mono text-slate-400">{elapsedTime}</p>
        </div>
      </div>

      {/* Log tail */}
      {logs.length > 0 && (
        <div className="mb-3 p-2 bg-slate-950 border border-slate-700 rounded text-xs text-slate-300 font-mono whitespace-pre-wrap max-h-40 overflow-y-auto">
          {logs.slice(-40).join("")}
        </div>
      )}

      {logs.length === 0 && isActive && (
        <div className="mb-3 p-2 bg-slate-950 border border-slate-700 rounded text-xs text-slate-500 italic">
          Waiting for output...
        </div>
      )}

      {/* Artifact link */}
      {artifactPath && (
        <button
          onClick={onArtifactClick}
          className="text-xs text-blue-400 hover:text-blue-300 underline"
        >
          View artifact →
        </button>
      )}
    </div>
  );
}
