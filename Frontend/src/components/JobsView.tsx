import { useState } from "react";
import { Check, Copy, Search, Sparkles } from "lucide-react";
import type { JobRecord, JobStatus } from "../lib/types";
import { getPartitionNumber } from "../lib/partition";
import {
  PriorityBadge,
  StatusBadge,
  formatDuration,
  shortId,
  timeAgo,
} from "./Badges";

interface JobsViewProps {
  jobs: JobRecord[];
  counts: Record<JobStatus, number>;
  statusFilter: string;
  priorityFilter: string;
  searchQuery: string;
  onStatusFilterChange: (status: string) => void;
  onPriorityFilterChange: (priority: string) => void;
  onSearchQueryChange: (q: string) => void;
  onSelectJob: (job: JobRecord) => void;
  onEnqueueClick: () => void;
}

const STATUS_TABS = ["ALL", "QUEUED", "PROCESSING", "COMPLETED", "DLQ"] as const;
const PRIORITY_OPTIONS = ["ALL", "HIGH", "MEDIUM", "LOW"] as const;

export function JobsView({
  jobs,
  counts,
  statusFilter,
  priorityFilter,
  searchQuery,
  onStatusFilterChange,
  onPriorityFilterChange,
  onSearchQueryChange,
  onSelectJob,
  onEnqueueClick,
}: JobsViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const totalCount =
    counts.QUEUED + counts.PROCESSING + counts.COMPLETED + counts.DLQ;

  function handleCopy(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    navigator.clipboard?.writeText(id);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1200);
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-[#0f1218]/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Status Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((status) => {
              const active = statusFilter === status;
              const count =
                status === "ALL" ? totalCount : counts[status as JobStatus] ?? 0;
              return (
                <button
                  key={status}
                  onClick={() => onStatusFilterChange(status)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-white/[0.12] text-white ring-1 ring-white/[0.12]"
                      : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200"
                  }`}
                >
                  <span>{status === "ALL" ? "All Jobs" : status}</span>
                  <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Priority Select */}
          <div className="flex items-center gap-2">
            <select
              value={priorityFilter}
              onChange={(e) => onPriorityFilterChange(e.target.value)}
              className="rounded-lg border border-white/[0.1] bg-[#090b10] px-3 py-1.5 text-xs text-zinc-200 focus:border-indigo-500/60 focus:outline-none"
            >
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p === "ALL" ? "All Priorities" : `Priority: ${p}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search by job ID, userId, or job type (e.g. EMAIL, IMAGE)..."
            className="w-full rounded-xl border border-white/[0.08] bg-[#090b10] py-2 pl-9 pr-4 text-xs text-zinc-100 placeholder-zinc-500 focus:border-indigo-500/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0f1218]/90">
        {jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Sparkles className="mb-3 h-7 w-7 text-zinc-600" />
            <p className="text-sm font-medium text-zinc-300">No matching jobs found</p>
            <p className="mt-1 text-xs text-zinc-500">
              Adjust your filters or submit a new job to see it move through the pipeline.
            </p>
            <button
              onClick={onEnqueueClick}
              className="mt-4 rounded-lg bg-indigo-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-400"
            >
              Enqueue Job
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] bg-white/[0.02] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <th className="px-4 py-3">Job ID</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">User / Partition</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Attempts</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3 text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {jobs.map((job) => {
                  const part = getPartitionNumber(job.userId);
                  return (
                    <tr
                      key={job.id}
                      onClick={() => onSelectJob(job)}
                      className="cursor-pointer transition hover:bg-white/[0.03]"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-zinc-200">{shortId(job.id)}</span>
                          <button
                            onClick={(e) => handleCopy(e, job.id)}
                            className="rounded p-1 text-zinc-500 transition hover:bg-white/[0.08] hover:text-zinc-200"
                            title="Copy full ID"
                          >
                            {copiedId === job.id ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                          {job.type}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-zinc-300">{job.userId}</span>
                          <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                            p:{part}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <PriorityBadge priority={job.priority} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={job.status} />
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-400">
                        {job.attempts}/{job.maxRetries}
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-400">
                        {formatDuration(job.startedAt, job.completedAt || job.failedAt)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] text-zinc-500">
                        {timeAgo(job.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
