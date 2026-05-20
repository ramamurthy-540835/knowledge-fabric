"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiClient, Job } from "@/lib/api";
import { Timeline } from "@/components/Timeline";

export default function JobPage() {
  const params = useParams();
  const jobId = params.id as string;
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const data = await apiClient.getJob(jobId);
        setJob(data);
      } catch (err) {
        setError(
          `Failed to load job: ${err instanceof Error ? err.message : "Unknown error"}`
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [jobId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-slate-400">Loading job...</div>
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="min-h-screen bg-slate-950 p-6">
        <Link
          href="/"
          className="text-sm text-slate-400 hover:text-slate-300 mb-6 inline-block"
        >
          ← Back
        </Link>
        <div className="text-red-400">{error || "Job not found"}</div>
      </div>
    );
  }

  // Overall stage badge
  const stageBadgeColor = {
    QUEUED: "bg-slate-700 text-slate-200",
    PLANNING: "bg-blue-900 text-blue-200",
    CODING: "bg-purple-900 text-purple-200",
    REVIEWING: "bg-orange-900 text-orange-200",
    DECISION: "bg-green-900 text-green-200",
    COMPLETE: "bg-emerald-900 text-emerald-200",
    FAILED: "bg-red-900 text-red-200",
  };

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Header */}
      <div className="border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <Link
            href="/"
            className="text-sm text-slate-400 hover:text-slate-300 mb-4 inline-block"
          >
            ← Back
          </Link>
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <h1 className="text-3xl font-semibold text-slate-50">{job.title}</h1>
              <p className="text-slate-400 mt-2">{job.description}</p>
            </div>
            <span
              className={`text-xs font-semibold px-3 py-1 rounded whitespace-nowrap flex-shrink-0 ${
                stageBadgeColor[job.current_stage as keyof typeof stageBadgeColor] ||
                stageBadgeColor.QUEUED
              }`}
            >
              {job.current_stage}
            </span>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        <Timeline jobId={jobId} initialJob={job} />
      </div>
    </div>
  );
}
