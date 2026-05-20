"use client";

import { useState, useEffect } from "react";
import { apiClient } from "@/lib/api";

interface NodeStatus {
  healthy: boolean;
  role?: string;
  vm_ip?: string;
  model?: string;
  error?: string;
}

interface HealthResponse {
  [key: string]: NodeStatus;
}

export function HealthStatus() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function checkHealth() {
      try {
        const data = await apiClient.health();
        setHealth(data);
        setLoading(false);
      } catch (error) {
        console.error("Health check failed:", error);
        setHealth(null);
        setLoading(false);
      }
    }

    // Check immediately
    checkHealth();

    // Then poll every 10 seconds
    const interval = setInterval(checkHealth, 10000);

    return () => clearInterval(interval);
  }, []);

  if (!health) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 rounded-full text-xs font-medium text-slate-300 border border-slate-700">
        <div className="w-2 h-2 bg-red-500 rounded-full" />
        Offline
      </div>
    );
  }

  const allHealthy = Object.values(health).every((node) => node.healthy);
  const healthyCount = Object.values(health).filter((node) => node.healthy).length;
  const totalCount = Object.keys(health).length;

  return (
    <div className="relative group">
      <button className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-full text-xs font-medium text-slate-300 border border-slate-700 transition-colors">
        <div
          className={`w-2 h-2 rounded-full ${
            allHealthy ? "bg-emerald-500" : "bg-amber-500"
          }`}
        />
        {healthyCount}/{totalCount} Nodes
      </button>

      {/* Tooltip */}
      <div className="hidden group-hover:block absolute right-0 mt-2 w-56 bg-slate-900 border border-slate-700 rounded-lg shadow-lg p-3 z-50">
        <p className="text-xs font-semibold text-slate-300 mb-2">Agent status:</p>
        <div className="space-y-2">
          {Object.entries(health).map(([agent, status]) => (
            <div key={agent} className="text-xs text-slate-400 flex items-start gap-2">
              <span
                className={`w-1.5 h-1.5 rounded-full mt-1 flex-shrink-0 ${
                  status.healthy ? "bg-emerald-500" : "bg-red-500"
                }`}
              />
              <div className="flex-1 min-w-0">
                <div className="font-medium text-slate-300">
                  {agent.charAt(0).toUpperCase() + agent.slice(1)}
                </div>
                <div className="text-slate-500">
                  {status.vm_ip} · {status.model}
                </div>
                {!status.healthy && status.error && (
                  <div className="text-red-400 mt-1">{status.error}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
