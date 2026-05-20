import type { Metadata } from "next";
import { HealthStatus } from "@/components/HealthStatus";
import "./globals.css";

export const metadata: Metadata = {
  title: "Knowledge Fabric",
  description: "Multi-agent code collaboration platform",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-slate-950 text-slate-50 flex flex-col min-h-screen">
        {/* Top bar */}
        <div className="border-b border-slate-800 bg-slate-900 px-6 py-3">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <h1 className="text-lg font-semibold text-slate-50">Knowledge Fabric</h1>
            <HealthStatus />
          </div>
        </div>

        {/* Content */}
        <div className="flex-1">{children}</div>
      </body>
    </html>
  );
}
