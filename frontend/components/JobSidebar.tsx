"use client";

import Link from "next/link";
import { Job } from "@/lib/api";

interface JobSidebarProps {
  jobs: Job[];
}

const stageColors: Record<string, string> = {
  QUEUED: "bg-slate-700 text-slate-200",
  PLANNING: "bg-blue-900 text-blue-200",
  CODING: "bg-purple-900 text-purple-200",
  REVIEWING: "bg-orange-900 text-orange-200",
  DECISION: "bg-green-900 text-green-200",
  COMPLETE: "bg-emerald-900 text-emerald-200",
  FAILED: "bg-red-900 text-red-200",
};

function formatDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  } catch {
    return "unknown";
  }
}

export function JobSidebar({ jobs }: JobSidebarProps) {
  return (
    <aside className="w-64 border-r border-slate-800 bg-slate-900 p-4 overflow-y-auto">
      <h2 className="text-sm font-semibold text-slate-400 mb-4 uppercase tracking-wide">
        Past jobs
      </h2>
      <div className="space-y-2">
        {jobs.length === 0 ? (
          <p className="text-xs text-slate-500 italic">No jobs yet</p>
        ) : (
          jobs.map((job) => (
            <Link
              key={job.job_id}
              href={`/jobs/${job.job_id}`}
              className="block p-3 rounded-md bg-slate-800 hover:bg-slate-700 transition-colors border border-slate-700 hover:border-slate-600"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-50 truncate">
                    {job.title}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {formatDate(job.created_at)}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold px-2 py-1 rounded whitespace-nowrap flex-shrink-0 ${
                    stageColors[job.current_stage] || stageColors.QUEUED
                  }`}
                >
                  {job.current_stage}
                </span>
              </div>
            </Link>
          ))
        )}
      </div>
    </aside>
  );
}
