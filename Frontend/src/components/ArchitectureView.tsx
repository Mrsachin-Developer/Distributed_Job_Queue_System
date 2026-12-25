import { useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Database,
  FileCode2,
  GitBranch,
  RefreshCw,
  Server,
  Shield,
  Terminal,
} from "lucide-react";
import { getApiUrl } from "../lib/api";

interface ArchitectureViewProps {
  onLoadPrometheus: () => Promise<string>;
  onLoadJsonMetrics: () => Promise<unknown>;
}

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Rate Limit & Backpressure",
    detail: "Atomic Redis Lua Token Bucket (100 burst, 10/s) + adaptive depth guard.",
    icon: Shield,
    tone: "text-indigo-300 bg-indigo-500/10 border-indigo-500/20",
  },
  {
    step: "02",
    title: "Dual-Write Ingestion",
    detail: "Durable insert into PostgreSQL first, then push to Redis list queue.",
    icon: Database,
    tone: "text-sky-300 bg-sky-500/10 border-sky-500/20",
  },
  {
    step: "03",
    title: "12 Partitioned Queues",
    detail: "Consistent hash on userId across 4 partitions × 3 priorities (5:2:1).",
    icon: GitBranch,
    tone: "text-amber-300 bg-amber-500/10 border-amber-500/20",
  },
  {
    step: "04",
    title: "7-Step Worker Pipeline",
    detail: "Atomic DB claim → Redis lock → Idempotency → Run → Complete → Unlock.",
    icon: Server,
    tone: "text-emerald-300 bg-emerald-500/10 border-emerald-500/20",
  },
];

const WORKER_STEPS = [
  "Atomic DB claim (UPDATE WHERE status='QUEUED')",
  "Acquire Redis lock (SET lock:{id} NX EX 120)",
  "Check idempotency key (EXISTS processed:{id})",
  "Execute handler (EMAIL / IMAGE / benchmark)",
  "Mark COMPLETED in PostgreSQL",
  "Set processed:{id} (1h TTL) in Redis",
  "Release distributed lock",
];

export function ArchitectureView({
  onLoadPrometheus,
  onLoadJsonMetrics,
}: ArchitectureViewProps) {
  const apiUrl = getApiUrl();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [rawTab, setRawTab] = useState<"json" | "prometheus" | null>(null);
  const [rawOutput, setRawOutput] = useState<string>("");
  const [loadingRaw, setLoadingRaw] = useState(false);

  const endpoints = [
    {
      method: "POST",
      path: "/jobs",
      desc: "Enqueue a single job (rate-limited + backpressure guarded)",
      curl: `curl -X POST ${apiUrl}/jobs -H "Content-Type: application/json" -d '{"userId":"alice","type":"EMAIL","priority":"high","payload":{"to":"a@b.com"}}'`,
    },
    {
      method: "POST",
      path: "/jobs/batch",
      desc: "Bulk insert into Postgres + parallel Redis pushes",
      curl: `curl -X POST ${apiUrl}/jobs/batch -H "Content-Type: application/json" -d '{"userId":"alice","jobs":[{"type":"EMAIL","priority":"high","payload":{"to":"a@b.com"}}]}'`,
    },
    {
      method: "GET",
      path: "/jobs",
      desc: "List persisted jobs with status, priority, and search filters",
      curl: `curl "${apiUrl}/jobs?limit=25"`,
    },
    {
      method: "GET",
      path: "/metrics/overview",
      desc: "Combined snapshot: Redis counters, 12 partitions, leases, workers, DB counts",
      curl: `curl ${apiUrl}/metrics/overview`,
    },
    {
      method: "GET",
      path: "/metrics/json",
      desc: "Cached (3s TTL) JSON metrics from Redis",
      curl: `curl ${apiUrl}/metrics/json`,
    },
    {
      method: "GET",
      path: "/metrics",
      desc: "Prometheus scrape endpoint (gauges & histograms)",
      curl: `curl ${apiUrl}/metrics`,
    },
  ];

  function copyText(key: string, text: string) {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1200);
  }

  async function inspectRaw(kind: "json" | "prometheus") {
    setRawTab(kind);
    setLoadingRaw(true);
    try {
      if (kind === "prometheus") {
        setRawOutput(await onLoadPrometheus());
      } else {
        setRawOutput(JSON.stringify(await onLoadJsonMetrics(), null, 2));
      }
    } catch (err) {
      setRawOutput(
        `Unable to load endpoint: ${err instanceof Error ? err.message : "Unknown error"}`,
      );
    } finally {
      setLoadingRaw(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* System Pipeline */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#0f1218]/90 p-6">
        <div className="mb-5">
          <h2 className="text-base font-semibold text-white">
            Hand-Engineered System Architecture
          </h2>
          <p className="text-xs text-zinc-500">
            Zero BullMQ, zero Celery, zero SQS — every distributed primitive built from scratch
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          {PIPELINE_STEPS.map((item, i) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="relative flex flex-col">
                <div className="flex-1 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
                  <div className="flex items-center justify-between">
                    <div
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${item.tone}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="font-mono text-[11px] text-zinc-600">{item.step}</span>
                  </div>
                  <h3 className="mt-3 text-xs font-semibold text-white">{item.title}</h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                    {item.detail}
                  </p>
                </div>
                {i < PIPELINE_STEPS.length - 1 && (
                  <ArrowRight className="absolute -right-2.5 top-1/2 z-10 hidden h-4 w-4 -translate-y-1/2 text-zinc-600 md:block" />
                )}
              </div>
            );
          })}
        </div>

        {/* 7-Step Defense in Depth */}
        <div className="mt-5 rounded-xl border border-white/[0.06] bg-[#07090d] p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-200">
              7-Step Exactly-Once Processing Pipeline
            </span>
            <span className="font-mono text-[10px] text-emerald-400">
              3-layer defense in depth
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {WORKER_STEPS.map((text, idx) => (
              <div
                key={text}
                className="flex items-start gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-[11px] text-zinc-300"
              >
                <span className="font-mono text-[10px] text-indigo-400">
                  {idx + 1}.
                </span>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* API Reference */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#0f1218]/90 p-6">
        <div className="mb-4 flex items-center gap-2">
          <Terminal className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-white">API Endpoint Reference</h2>
        </div>

        <div className="divide-y divide-white/[0.05]">
          {endpoints.map((ep) => (
            <div
              key={`${ep.method}-${ep.path}`}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                      ep.method === "POST"
                        ? "bg-amber-500/15 text-amber-300"
                        : "bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    {ep.method}
                  </span>
                  <code className="font-mono text-xs text-white">{ep.path}</code>
                </div>
                <p className="mt-1 text-[11px] text-zinc-500">{ep.desc}</p>
              </div>
              <button
                onClick={() => copyText(ep.path, ep.curl)}
                className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-zinc-300 transition hover:bg-white/[0.08] sm:self-center"
              >
                {copiedKey === ep.path ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy curl
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Live Metrics Inspector */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#0f1218]/90 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">Raw Telemetry Inspector</h2>
              <p className="text-xs text-zinc-500">
                Inspect live Prometheus exposition format or JSON metrics directly
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => inspectRaw("json")}
              className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
                rawTab === "json"
                  ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-200"
                  : "border-white/[0.08] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.07]"
              }`}
            >
              GET /metrics/json
            </button>
            <button
              onClick={() => inspectRaw("prometheus")}
              className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
                rawTab === "prometheus"
                  ? "border-sky-500/40 bg-sky-500/15 text-sky-200"
                  : "border-white/[0.08] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.07]"
              }`}
            >
              GET /metrics
            </button>
          </div>
        </div>

        {rawTab && (
          <div className="mt-4 overflow-hidden rounded-xl border border-white/[0.06] bg-[#07090d]">
            {loadingRaw ? (
              <div className="flex items-center gap-2 p-4 text-xs text-zinc-400">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Fetching telemetry...
              </div>
            ) : (
              <pre className="max-h-72 overflow-auto p-4 font-mono text-[11px] leading-relaxed text-zinc-300">
                {rawOutput}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
