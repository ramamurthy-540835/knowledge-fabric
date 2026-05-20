import { apiClient } from "@/lib/api";
import { JobSidebar } from "@/components/JobSidebar";
import { NewJobForm } from "@/components/NewJobForm";

export default async function Home() {
  let jobs = [];
  try {
    jobs = await apiClient.listJobs();
  } catch (error) {
    console.error("Failed to fetch jobs:", error);
  }

  return (
    <div className="flex h-full bg-slate-950">
      <JobSidebar jobs={jobs} />
      <NewJobForm />
    </div>
  );
}
