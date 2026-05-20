"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient, JobRequest, JiraTicket } from "@/lib/api";

export function NewJobForm() {
  const router = useRouter();
  const [tab, setTab] = useState<"paste" | "jira">("paste");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [ticketId, setTicketId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleFetchJira() {
    if (!ticketId.trim()) {
      setError("Please enter a ticket ID");
      return;
    }
    try {
      setError("");
      setLoading(true);
      const ticket = await apiClient.fetchJiraTicket(ticketId);
      setTitle(ticket.title);
      setDescription(ticket.description);
      setTab("paste");
    } catch (err) {
      setError(`Failed to fetch ticket: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleRun() {
    if (!title.trim() || !description.trim()) {
      setError("Please fill in title and description");
      return;
    }
    try {
      setError("");
      setLoading(true);
      const req: JobRequest = { title, description };
      const result = await apiClient.createJob(req);
      router.push(`/jobs/${result.job_id}`);
    } catch (err) {
      setError(`Failed to create job: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-lg p-6">
        <h1 className="text-2xl font-semibold text-slate-50 mb-6">New job</h1>

        {/* Tabs */}
        <div className="flex gap-2 mb-6 border-b border-slate-800">
          <button
            onClick={() => setTab("paste")}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === "paste"
                ? "border-slate-50 text-slate-50"
                : "border-transparent text-slate-500 hover:text-slate-400"
            }`}
          >
            Paste
          </button>
          <button
            onClick={() => setTab("jira")}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === "jira"
                ? "border-slate-50 text-slate-50"
                : "border-transparent text-slate-500 hover:text-slate-400"
            }`}
          >
            From Jira
          </button>
        </div>

        {/* Tab content */}
        {tab === "paste" && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="E.g., Build payment processing system"
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded text-slate-50 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="E.g., Implement Stripe integration with webhook support..."
                rows={6}
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded text-slate-50 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>
          </div>
        )}

        {tab === "jira" && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <input
                type="text"
                value={ticketId}
                onChange={(e) => setTicketId(e.target.value)}
                placeholder="E.g., EKF-1"
                className="flex-1 px-3 py-2 bg-slate-800 border border-slate-700 rounded text-slate-50 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
              <button
                onClick={handleFetchJira}
                disabled={loading}
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-slate-50 rounded font-medium transition-colors"
              >
                {loading ? "Loading..." : "Fetch"}
              </button>
            </div>
            {title && description && (
              <div className="p-3 bg-slate-800 border border-slate-700 rounded">
                <p className="text-sm font-medium text-slate-300 mb-2">
                  {title}
                </p>
                <p className="text-sm text-slate-400">{description}</p>
              </div>
            )}
          </div>
        )}

        {/* Error message */}
        {error && (
          <div className="mt-4 p-3 bg-red-900 border border-red-800 rounded text-red-200 text-sm">
            {error}
          </div>
        )}

        {/* Run button */}
        <button
          onClick={handleRun}
          disabled={loading || !title.trim() || !description.trim()}
          className="w-full mt-6 px-6 py-3 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-900 rounded font-semibold transition-colors"
        >
          {loading ? "Running..." : "Run"}
        </button>
      </div>
    </div>
  );
}
