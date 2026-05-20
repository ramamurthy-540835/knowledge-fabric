"use client";

import { useState, useEffect } from "react";
import { apiClient } from "@/lib/api";
import Markdown from "react-markdown";
import Prism from "prismjs";
import "prismjs/themes/prism-tomorrow.css";
import "prismjs/components/prism-python";
import "prismjs/components/prism-javascript";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-bash";

interface ArtifactViewerProps {
  jobId: string;
  verdict?: string;
  onRerun?: () => void;
}

type TabType = "plan" | "code" | "review" | "final";

export function ArtifactViewer({ jobId, verdict, onRerun }: ArtifactViewerProps) {
  const [activeTab, setActiveTab] = useState<TabType>("plan");
  const [artifacts, setArtifacts] = useState<Record<TabType, string>>({
    plan: "",
    code: "",
    review: "",
    final: "",
  });
  const [loading, setLoading] = useState<Record<TabType, boolean>>({
    plan: false,
    code: false,
    review: false,
    final: false,
  });
  const [errors, setErrors] = useState<Record<TabType, string>>({
    plan: "",
    code: "",
    review: "",
    final: "",
  });

  useEffect(() => {
    const tabs: TabType[] = ["plan", "code", "review", "final"];
    tabs.forEach((tab) => {
      loadArtifact(tab);
    });
  }, [jobId]);

  async function loadArtifact(tab: TabType) {
    setLoading((prev) => ({ ...prev, [tab]: true }));
    try {
      const content = await apiClient.getArtifact(jobId, tab);
      setArtifacts((prev) => ({ ...prev, [tab]: content }));
      setErrors((prev) => ({ ...prev, [tab]: "" }));
      setTimeout(() => Prism.highlightAll(), 0);
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        [tab]: err instanceof Error ? err.message : "Failed to load",
      }));
    } finally {
      setLoading((prev) => ({ ...prev, [tab]: false }));
    }
  }

  const tabs: Array<{ id: TabType; label: string; markdown: boolean }> = [
    { id: "plan", label: "Plan", markdown: true },
    { id: "code", label: "Code", markdown: false },
    { id: "review", label: "Review", markdown: true },
    { id: "final", label: "Final", markdown: true },
  ];

  return (
    <div className="space-y-4">
      {/* Verdict badge */}
      {verdict && (
        <div className="flex items-center justify-between p-4 bg-slate-900 border border-slate-800 rounded">
          <div className="flex items-center gap-3">
            {verdict.includes("ACCEPT") || verdict.includes("PASS") ? (
              <div className="inline-block px-3 py-1 bg-emerald-900 text-emerald-200 text-sm font-semibold rounded">
                ✓ Accepted
              </div>
            ) : (
              <div className="inline-block px-3 py-1 bg-amber-900 text-amber-200 text-sm font-semibold rounded">
                ! Fix required
              </div>
            )}
            <p className="text-sm text-slate-300">{verdict}</p>
          </div>
          {verdict.includes("FIX") && onRerun && (
            <button
              onClick={onRerun}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-sm font-medium rounded transition-colors"
            >
              Re-run with fix
            </button>
          )}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-800">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === tab.id
                ? "border-slate-50 text-slate-50"
                : "border-transparent text-slate-500 hover:text-slate-400"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="bg-slate-900 border border-slate-800 rounded">
        {loading[activeTab] && (
          <div className="p-4 text-slate-400 text-sm">Loading...</div>
        )}

        {errors[activeTab] && (
          <div className="p-4 text-red-400 text-sm">{errors[activeTab]}</div>
        )}

        {!loading[activeTab] && !errors[activeTab] && artifacts[activeTab] && (
          <div className="p-4">
            {tabs.find((t) => t.id === activeTab)?.markdown ? (
              <div className="prose prose-invert max-w-none text-sm">
                <Markdown
                  components={{
                    h1: ({ children }) => (
                      <h1 className="text-lg font-bold text-slate-50 mt-4 mb-2">
                        {children}
                      </h1>
                    ),
                    h2: ({ children }) => (
                      <h2 className="text-base font-bold text-slate-100 mt-3 mb-2">
                        {children}
                      </h2>
                    ),
                    h3: ({ children }) => (
                      <h3 className="text-sm font-bold text-slate-200 mt-2 mb-1">
                        {children}
                      </h3>
                    ),
                    p: ({ children }) => (
                      <p className="text-slate-300 mb-3 leading-relaxed">
                        {children}
                      </p>
                    ),
                    ul: ({ children }) => (
                      <ul className="list-disc list-inside text-slate-300 mb-3 space-y-1">
                        {children}
                      </ul>
                    ),
                    li: ({ children }) => (
                      <li className="text-slate-300">{children}</li>
                    ),
                    code: ({ className, children }) => (
                      <code
                        className={`${className} bg-slate-800 px-1.5 py-0.5 rounded text-slate-100 text-xs`}
                      >
                        {children}
                      </code>
                    ),
                    pre: ({ children }) => (
                      <pre className="bg-slate-800 p-3 rounded text-xs overflow-x-auto mb-3">
                        {children}
                      </pre>
                    ),
                  }}
                >
                  {artifacts[activeTab]}
                </Markdown>
              </div>
            ) : (
              <pre className="text-xs text-slate-300 font-mono whitespace-pre-wrap overflow-x-auto max-h-96">
                <code>{artifacts[activeTab]}</code>
              </pre>
            )}
          </div>
        )}

        {!loading[activeTab] && !artifacts[activeTab] && !errors[activeTab] && (
          <div className="p-4 text-slate-500 text-sm italic">
            No artifact available yet
          </div>
        )}
      </div>
    </div>
  );
}
