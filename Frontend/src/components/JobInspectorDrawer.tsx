import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  GitBranch,
  Server,
  User,
  X,
} from "lucide-react";
import type { JobRecord } from "../lib/types";
import { getPartitionedQueue } from "../lib/partition";
import { PriorityBadge, StatusBadge, formatDuration, formatTime } from "./Badges";

interface JobInspectorDrawerProps {
  job: JobRecord | null;
  onClose: () => void;
}

export function JobInspectorDrawer({ job, onClose }: JobInspectorDrawerProps) {
  const [copiedId, setCopiedId] = useState(false);

  if (!job) return null;

  const queueName = getPartitionedQueue(job.priority, job.userId);
  const duration = formatDuration(job.startedAt, job.completedAt || job.failedAt);

  function copyId() {
    if (!job) return;
    navigator.clipboard?.writeText(job.id);
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1200);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
      />

      {/* Drawer */}
      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-white/[0.08] bg-[#0e1016] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-white/[0.07] px-6 py-5">
          <div className="min-w-0 pr-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={job.status} />
              <PriorityBadge priority={job.priority} />
              <span className="rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                {job.type}
              </span>
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <h2 className="truncate font-mono text-xs text-zinc-200">{job.id}</h2>
              <button
                onClick={copyId}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-zinc-400 transition hover:text-white"
                title="Copy Job ID"
              >
                {copiedId ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>
          <button
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                <User className="h-3 w-3" /> Tenant / User ID
              </div>
              <div className="mt-1 truncate font-mono text-xs text-zinc-100">
                {job.userId}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                <Server className="h-3 w-3" /> Worker ID
              </div>
              <div className="mt-1 truncate font-mono text-xs text-zinc-100">
                {job.workerId || "Unassigned"}
              </div>
            </div>
            <div className="col-span-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                <GitBranch className="h-3 w-3" /> Routed Redis Partition
              </div>
              <div className="mt-1 font-mono text-xs text-indigo-300">{queueName}</div>
            </div>
          </div>

          {/* Retry Bar */}
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Retry Attempts</span>
              <span className="font-mono text-zinc-100">
                {job.attempts} / {job.maxRetries}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className={`h-full rounded-full transition-all ${
                  job.status === "DLQ"
                    ? "bg-rose-500"
                    : job.attempts > 1
                      ? "bg-amber-400"
                      : "bg-emerald-400"
                }`}
                style={{
                  width: `${Math.min(100, (job.attempts / Math.max(1, job.maxRetries)) * 100)}%`,
                }}
              />
            </div>
          </div>

          {/* Error Banner */}
          {job.errorMessage && (
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                Last Recorded Error
              </div>
              <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-rose-200/90">
                {job.errorMessage}
              </p>
            </div>
          )}

          {/* Lifecycle Timeline */}
          <div>
            <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
              <Clock className="h-3.5 w-3.5 text-zinc-500" />
              Execution Timeline
            </h3>
            <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
              <TimelineRow label="Created (DB + Redis)" time={formatTime(job.createdAt)} active />
              <TimelineRow
                label="Claimed by Worker"
                time={formatTime(job.startedAt)}
                active={Boolean(job.startedAt)}
              />
              {job.status === "DLQ" ? (
                <TimelineRow
                  label="Moved to DLQ"
                  time={formatTime(job.failedAt)}
                  active
                  tone="error"
                />
              ) : (
                <TimelineRow
                  label="Completed"
                  time={formatTime(job.completedAt)}
                  active={Boolean(job.completedAt)}
                  tone="success"
                />
              )}
              <div className="flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-xs">
                <span className="text-zinc-500">Execution Duration</span>
                <span className="font-mono text-zinc-200">{duration}</span>
              </div>
            </div>
          </div>

          {/* Payload */}
          <div>
            <h3 className="mb-2 text-xs font-medium text-zinc-300">Job Payload</h3>
            <pre className="overflow-x-auto rounded-xl border border-white/[0.06] bg-[#07090d] p-4 font-mono text-[11px] leading-relaxed text-sky-200">
              {JSON.stringify(job.payload, null, 2)}
            </pre>
          </div>
        </div>
      </aside>
    </div>
  );
}

function TimelineRow({
  label,
  time,
  active,
  tone = "default",
}: {
  label: string;
  time: string;
  active: boolean;
  tone?: "default" | "success" | "error";
}) {
  const dotClass = !active
    ? "bg-zinc-700"
    : tone === "success"
      ? "bg-emerald-400"
      : tone === "error"
        ? "bg-rose-400"
        : "bg-indigo-400";

  return (
    <div className="flex items-center justify-between text-xs">
      <div className="flex items-center gap-2.5">
        <span className={`h-2 w-2 rounded-full ${dotClass}`} />
        <span className={active ? "text-zinc-200" : "text-zinc-500"}>{label}</span>
      </div>
      <span className="font-mono text-[11px] text-zinc-400">{time}</span>
    </div>
  );
}
