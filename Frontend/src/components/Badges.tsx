import type { DbPriority, JobStatus, Priority } from "../lib/types";

export function StatusBadge({ status }: { status: JobStatus }) {
  const styles: Record<JobStatus, string> = {
    COMPLETED: "bg-emerald-500/12 text-emerald-300 ring-emerald-500/25",
    PROCESSING: "bg-amber-500/12 text-amber-300 ring-amber-500/25",
    QUEUED: "bg-sky-500/12 text-sky-300 ring-sky-500/25",
    DLQ: "bg-rose-500/12 text-rose-300 ring-rose-500/25",
  };
  const dots: Record<JobStatus, string> = {
    COMPLETED: "bg-emerald-400",
    PROCESSING: "bg-amber-400 animate-subtle-pulse",
    QUEUED: "bg-sky-400",
    DLQ: "bg-rose-400",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${styles[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dots[status]}`} />
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: DbPriority | Priority }) {
  const normalized = priority.toUpperCase() as DbPriority;
  const styles: Record<DbPriority, string> = {
    HIGH: "bg-rose-500/10 text-rose-300 border-rose-500/20",
    MEDIUM: "bg-amber-500/10 text-amber-300 border-amber-500/20",
    LOW: "bg-zinc-500/15 text-zinc-300 border-zinc-500/25",
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide ${styles[normalized]}`}
    >
      {normalized}
    </span>
  );
}

export function shortId(id: string): string {
  if (id.length <= 12) return id;
  return `${id.slice(0, 8)}…`;
}

export function timeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 5) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

export function formatDuration(start: string | null, end: string | null): string {
  if (!start || !end) return "—";
  const ms = Math.max(0, new Date(end).getTime() - new Date(start).getTime());
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
