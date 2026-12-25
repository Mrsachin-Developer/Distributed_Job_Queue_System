import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Gauge,
  Layers,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { OverviewResponse, Priority, ThroughputPoint } from "../lib/types";

interface OverviewViewProps {
  overview: OverviewResponse | null;
  history: ThroughputPoint[];
  onQuickEnqueue: () => void;
  onViewJobs: (status?: string) => void;
}

const PRIORITY_META: Record<
  Priority,
  { label: string; weight: string; bar: string; badge: string; ring: string }
> = {
  high: {
    label: "HIGH PRIORITY",
    weight: "5× weight",
    bar: "bg-rose-400",
    badge: "bg-rose-500/12 text-rose-300 border-rose-500/20",
    ring: "ring-rose-500/15",
  },
  medium: {
    label: "MEDIUM PRIORITY",
    weight: "2× weight",
    bar: "bg-amber-400",
    badge: "bg-amber-500/12 text-amber-300 border-amber-500/20",
    ring: "ring-amber-500/15",
  },
  low: {
    label: "LOW PRIORITY",
    weight: "1× weight",
    bar: "bg-sky-400",
    badge: "bg-sky-500/12 text-sky-300 border-sky-500/20",
    ring: "ring-sky-500/15",
  },
};

export function OverviewView({
  overview,
  history,
  onQuickEnqueue,
  onViewJobs,
}: OverviewViewProps) {
  if (!overview) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.02]"
          />
        ))}
      </div>
    );
  }

  const { totals, processing, processed } = overview.metrics;
  const activeProcessing = Object.values(processing).reduce(
    (sum, n) => sum + Number(n || 0),
    0,
  );
  const successDenominator = totals.processed + totals.dlq;
  const successRate =
    successDenominator > 0
      ? ((totals.processed / successDenominator) * 100).toFixed(1)
      : "100.0";

  const jobTypeData = Object.entries(processed)
    .map(([type, count]) => ({ type, count: Number(count || 0) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const barColors = ["#818cf8", "#38bdf8", "#34d399", "#fbbf24", "#fb7185", "#a78bfa"];

  const maxDepth = Math.max(
    5,
    ...overview.queues.map((q) => q.depth),
  );

  return (
    <div className="space-y-6">
      {/* Alert Banner (only prominent when firing) */}
      {overview.alertState === "firing" && (
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>
              <strong className="font-semibold">Failure Spike Alert Firing:</strong>{" "}
              Error rate exceeded 5% over the last 3-minute sliding window.
            </span>
          </div>
          <button
            onClick={() => onViewJobs("DLQ")}
            className="shrink-0 rounded-lg border border-rose-400/30 bg-rose-500/20 px-3 py-1 text-xs font-medium text-rose-100 hover:bg-rose-500/30"
          >
            Inspect DLQ
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Processed Jobs"
          value={totals.processed.toLocaleString()}
          subtitle={`${successRate}% success rate`}
          icon={CheckCircle2}
          accent="text-emerald-400"
          glow="bg-emerald-500/10"
          onClick={() => onViewJobs("COMPLETED")}
        />
        <KpiCard
          title="Active Processing"
          value={activeProcessing.toLocaleString()}
          subtitle={`${overview.activeWorkers.length} active worker${overview.activeWorkers.length === 1 ? "" : "s"}`}
          icon={Activity}
          accent="text-amber-400"
          glow="bg-amber-500/10"
          onClick={() => onViewJobs("PROCESSING")}
        />
        <KpiCard
          title="Queue Depth"
          value={overview.totalQueueDepth.toLocaleString()}
          subtitle={`Backpressure: ${overview.backpressure.status}`}
          icon={Layers}
          accent="text-sky-400"
          glow="bg-sky-500/10"
          onClick={() => onViewJobs("QUEUED")}
        />
        <KpiCard
          title="DLQ / Failed"
          value={totals.dlq.toLocaleString()}
          subtitle={`${totals.retry.toLocaleString()} retries · ${totals.failed.toLocaleString()} errors`}
          icon={XCircle}
          accent="text-rose-400"
          glow="bg-rose-500/10"
          onClick={() => onViewJobs("DLQ")}
        />
      </div>

      {/* Charts Row */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Live Trend Chart */}
        <div className="rounded-2xl border border-white/[0.07] bg-[#0f1218]/90 p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">Live Queue Depth</h2>
              <p className="text-xs text-zinc-500">
                Real-time total backlog across all 12 Redis partitions
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-indigo-400" />
                Queue depth
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-zinc-500">
                Soft cap {overview.backpressure.softThreshold.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 6, right: 6, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="depthGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#818cf8" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#818cf8" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="time"
                  tick={{ fill: "#71717a", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#71717a", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#141821",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: "10px",
                    fontSize: "12px",
                    color: "#f4f4f5",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="depth"
                  name="Queue Depth"
                  stroke="#818cf8"
                  strokeWidth={2}
                  fill="url(#depthGradient)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Job Types Breakdown */}
        <div className="rounded-2xl border border-white/[0.07] bg-[#0f1218]/90 p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-white">Processed by Type</h2>
            <p className="text-xs text-zinc-500">Redis hash counters per job handler</p>
          </div>

          {jobTypeData.length === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center text-center">
              <Gauge className="mb-2 h-6 w-6 text-zinc-600" />
              <p className="text-xs text-zinc-400">No jobs processed yet</p>
              <button
                onClick={onQuickEnqueue}
                className="mt-3 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-500/20"
              >
                Enqueue your first job
              </button>
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={jobTypeData}
                  layout="vertical"
                  margin={{ top: 4, right: 12, left: 4, bottom: 0 }}
                >
                  <CartesianGrid stroke="rgba(255,255,255,0.04)" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: "#71717a", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="type"
                    width={72}
                    tick={{ fill: "#d4d4d8", fontSize: 11, fontFamily: "JetBrains Mono" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.04)" }}
                    contentStyle={{
                      backgroundColor: "#141821",
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: "10px",
                      fontSize: "12px",
                      color: "#f4f4f5",
                    }}
                  />
                  <Bar dataKey="count" name="Processed" radius={[0, 6, 6, 0]} barSize={20}>
                    {jobTypeData.map((_, i) => (
                      <Cell key={i} fill={barColors[i % barColors.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* 12-Partition Queue Matrix */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#0f1218]/90 p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Partitioned Priority Queues &amp; Leases
            </h2>
            <p className="text-xs text-zinc-500">
              Consistent-hashed by <code className="font-mono text-zinc-400">userId</code>{" "}
              across 4 partitions per priority · weighted round-robin scheduler (5:2:1)
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Alert state: {overview.alertState}
          </div>
        </div>

        <div className="space-y-4">
          {(["high", "medium", "low"] as Priority[]).map((priority) => {
            const meta = PRIORITY_META[priority];
            const group = overview.queues.filter((q) => q.priority === priority);

            return (
              <div key={priority}>
                <div className="mb-2 flex items-center gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider ${meta.badge}`}
                  >
                    {meta.label}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500">{meta.weight}</span>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {group.map((q) => {
                    const pct = Math.min(100, Math.round((q.depth / maxDepth) * 100));
                    return (
                      <div
                        key={q.name}
                        className={`rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 ring-1 ring-inset ${meta.ring} transition hover:border-white/[0.12] hover:bg-white/[0.035]`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[11px] text-zinc-300">
                            partition:{q.partition}
                          </span>
                          <span className="font-mono text-sm font-semibold text-white">
                            {q.depth}
                          </span>
                        </div>

                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${meta.bar}`}
                            style={{ width: `${q.depth === 0 ? 0 : Math.max(8, pct)}%` }}
                          />
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2 text-[10px]">
                          <span
                            className={`truncate font-mono ${
                              q.owner ? "text-zinc-400" : "text-zinc-600"
                            }`}
                            title={q.owner || "Unclaimed"}
                          >
                            {q.owner ? `● ${q.owner}` : "○ unclaimed"}
                          </span>
                          {q.leaseTtl > 0 && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-zinc-500">
                              <Clock className="h-2.5 w-2.5" />
                              {q.leaseTtl}s
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Worker Cluster Strip */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#0f1218]/90 p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">Active Worker Nodes</h2>
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] text-zinc-300">
              {overview.activeWorkers.length}
            </span>
          </div>
          <span className="font-mono text-[11px] text-zinc-500">
            Heartbeat TTL: 15s · Lease TTL: 30s
          </span>
        </div>

        {overview.activeWorkers.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/[0.1] bg-white/[0.015] px-4 py-5 text-center text-xs text-zinc-500">
            No live workers registered in Redis right now. Run{" "}
            <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-zinc-300">
              npm run worker
            </code>{" "}
            to start consuming partitions.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {overview.activeWorkers.map((w) => {
              const owned = overview.queues.filter((q) => q.owner === w).length;
              return (
                <div
                  key={w}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-subtle-pulse" />
                  <span className="font-mono text-xs text-zinc-100">{w}</span>
                  <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                    {owned} {owned === 1 ? "part" : "parts"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent,
  glow,
  onClick,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof Activity;
  accent: string;
  glow: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="group rounded-2xl border border-white/[0.07] bg-[#0f1218]/90 p-5 text-left transition hover:border-white/[0.14] hover:bg-[#131720]"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-zinc-400">{title}</span>
        <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${glow}`}>
          <Icon className={`h-4 w-4 ${accent}`} />
        </div>
      </div>
      <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-white">
        {value}
      </div>
      <div className="mt-1 text-[11px] text-zinc-500 transition group-hover:text-zinc-400">
        {subtitle}
      </div>
    </button>
  );
}
