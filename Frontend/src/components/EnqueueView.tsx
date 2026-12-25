import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  GitBranch,
  Layers,
  Loader2,
  Send,
  Zap,
} from "lucide-react";
import type {
  CreateBatchResponse,
  CreateJobPayload,
  CreateJobResponse,
  Priority,
} from "../lib/types";
import { getPartitionNumber, getPartitionedQueue, hashString } from "../lib/partition";

interface EnqueueViewProps {
  onSubmitSingle: (payload: CreateJobPayload) => Promise<CreateJobResponse>;
  onSubmitBatch: (body: {
    userId: string;
    jobs: Array<{
      type: string;
      priority: Priority;
      payload: Record<string, unknown>;
      maxRetries?: number;
    }>;
  }) => Promise<CreateBatchResponse>;
  onGoToJobs: () => void;
}

const PRESETS: Record<string, { label: string; payload: Record<string, unknown> }> = {
  EMAIL: {
    label: "EMAIL (2s sim)",
    payload: { to: "user@example.com", subject: "Welcome to QueueForge" },
  },
  IMAGE: {
    label: "IMAGE (3s sim)",
    payload: { file: "product-banner.png", resize: "1280x720" },
  },
  benchmark: {
    label: "benchmark (1ms)",
    payload: { run: "showcase-burst", source: "dashboard" },
  },
};

export function EnqueueView({
  onSubmitSingle,
  onSubmitBatch,
  onGoToJobs,
}: EnqueueViewProps) {
  const [submitMode, setSubmitMode] = useState<"single" | "batch">("single");
  const [userId, setUserId] = useState("alice");
  const [jobType, setJobType] = useState("EMAIL");
  const [priority, setPriority] = useState<Priority>("high");
  const [maxRetries, setMaxRetries] = useState(3);
  const [payloadText, setPayloadText] = useState(
    JSON.stringify(PRESETS.EMAIL.payload, null, 2),
  );

  // Batch controls
  const [batchCount, setBatchCount] = useState(12);
  const [highPct, setHighPct] = useState(50);
  const [medPct, setMedPct] = useState(30);
  const [batchType, setBatchType] = useState("benchmark");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreateJobResponse | CreateBatchResponse | null>(
    null,
  );

  const safeUser = userId.trim() || "default";
  const hashVal = useMemo(() => hashString(safeUser), [safeUser]);
  const partitionNum = useMemo(() => getPartitionNumber(safeUser), [safeUser]);
  const targetQueue = useMemo(
    () => getPartitionedQueue(priority, safeUser),
    [priority, safeUser],
  );

  const lowPct = Math.max(0, 100 - highPct - medPct);

  function applyPreset(type: string) {
    setJobType(type);
    if (PRESETS[type]) {
      setPayloadText(JSON.stringify(PRESETS[type].payload, null, 2));
    }
  }

  async function handleSingleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!userId.trim()) {
      setError("A non-empty userId is required for rate limiting and partition routing.");
      return;
    }
    if (!jobType.trim()) {
      setError("Job type is required.");
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      const val = JSON.parse(payloadText || "{}");
      if (!val || typeof val !== "object" || Array.isArray(val)) {
        throw new Error("Payload must be a JSON object.");
      }
      parsed = val as Record<string, unknown>;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid JSON payload");
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSubmitSingle({
        userId: userId.trim(),
        type: jobType.trim(),
        priority,
        payload: parsed,
        maxRetries,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit job");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBatchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!userId.trim()) {
      setError("A non-empty userId is required.");
      return;
    }

    const count = Math.min(Math.max(1, batchCount), 100);
    const highCount = Math.round((count * highPct) / 100);
    const medCount = Math.round((count * medPct) / 100);
    const lowCount = Math.max(0, count - highCount - medCount);

    const priorities: Priority[] = [
      ...Array<Priority>(highCount).fill("high"),
      ...Array<Priority>(medCount).fill("medium"),
      ...Array<Priority>(lowCount).fill("low"),
    ];

    const jobs = priorities.slice(0, count).map((p, idx) => ({
      type: batchType,
      priority: p,
      maxRetries,
      payload:
        batchType === "EMAIL"
          ? { to: `${userId.trim()}-${idx}@example.com`, subject: `Batch #${idx + 1}` }
          : batchType === "IMAGE"
            ? { file: `batch-image-${idx + 1}.png` }
            : { batchSeq: idx + 1, source: "queueforge-ui" },
    }));

    setSubmitting(true);
    try {
      const res = await onSubmitBatch({ userId: userId.trim(), jobs });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit batch");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      {/* Form Panel */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#0f1218]/90 p-6 lg:col-span-3">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Enqueue Studio</h2>
            <p className="text-xs text-zinc-500">
              Dual-writes directly to PostgreSQL and consistent-hashed Redis queues
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-white/[0.07] bg-black/30 p-1">
            <button
              type="button"
              onClick={() => {
                setSubmitMode("single");
                setError(null);
                setResult(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                submitMode === "single"
                  ? "bg-white/[0.1] text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Send className="h-3 w-3" />
              Single
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmitMode("batch");
                setError(null);
                setResult(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                submitMode === "batch"
                  ? "bg-white/[0.1] text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Layers className="h-3 w-3" />
              Batch
            </button>
          </div>
        </div>

        {submitMode === "single" ? (
          <form onSubmit={handleSingleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  userId (Tenant &amp; Hash Key)
                </label>
                <input
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="alice"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#090b10] px-3 py-2 font-mono text-xs text-white focus:border-indigo-500/60 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Job Type
                </label>
                <input
                  value={jobType}
                  onChange={(e) => setJobType(e.target.value)}
                  placeholder="EMAIL"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#090b10] px-3 py-2 font-mono text-xs text-white focus:border-indigo-500/60 focus:outline-none"
                />
              </div>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-zinc-500">Presets:</span>
              {Object.entries(PRESETS).map(([key, p]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${
                    jobType === key
                      ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-200"
                      : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Priority & Retries */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Priority Tier
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["high", "medium", "low"] as Priority[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`rounded-xl border py-2 text-xs font-medium uppercase transition ${
                        priority === p
                          ? p === "high"
                            ? "border-rose-500/40 bg-rose-500/15 text-rose-200"
                            : p === "medium"
                              ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                              : "border-sky-500/40 bg-sky-500/15 text-sky-200"
                          : "border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Max Retries
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={maxRetries}
                  onChange={(e) => setMaxRetries(Number(e.target.value) || 3)}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#090b10] px-3 py-2 font-mono text-xs text-white focus:border-indigo-500/60 focus:outline-none"
                />
              </div>
            </div>

            {/* Payload */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                JSON Payload
              </label>
              <textarea
                rows={5}
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                spellCheck={false}
                className="w-full rounded-xl border border-white/[0.1] bg-[#07090d] p-3 font-mono text-xs text-sky-200 focus:border-indigo-500/60 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-400 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Submit to POST /jobs
            </button>
          </form>
        ) : (
          <form onSubmit={handleBatchSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  userId
                </label>
                <input
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#090b10] px-3 py-2 font-mono text-xs text-white focus:border-indigo-500/60 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Job Type
                </label>
                <select
                  value={batchType}
                  onChange={(e) => setBatchType(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#090b10] px-3 py-2 font-mono text-xs text-white focus:border-indigo-500/60 focus:outline-none"
                >
                  <option value="benchmark">benchmark (fast 1ms)</option>
                  <option value="EMAIL">EMAIL (simulated 2s)</option>
                  <option value="IMAGE">IMAGE (simulated 3s)</option>
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-300">Batch Size</span>
                <span className="font-mono text-indigo-300">{batchCount} jobs</span>
              </div>
              <input
                type="range"
                min={2}
                max={100}
                value={batchCount}
                onChange={(e) => setBatchCount(Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>

            <div className="space-y-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300">Priority Mix</span>
                <span className="font-mono text-[11px] text-zinc-400">
                  H:{highPct}% · M:{medPct}% · L:{lowPct}%
                </span>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[11px] text-rose-300">
                  <span>High</span>
                  <span className="font-mono">{highPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={highPct}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setHighPct(next);
                    if (next + medPct > 100) setMedPct(100 - next);
                  }}
                  className="w-full accent-rose-400"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[11px] text-amber-300">
                  <span>Medium</span>
                  <span className="font-mono">{medPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100 - highPct}
                  value={medPct}
                  onChange={(e) => setMedPct(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </div>
              <div className="h-2 flex w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div className="bg-rose-400" style={{ width: `${highPct}%` }} />
                <div className="bg-amber-400" style={{ width: `${medPct}%` }} />
                <div className="bg-sky-400" style={{ width: `${lowPct}%` }} />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-400 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Zap className="h-4 w-4" />
              )}
              Submit {batchCount} Jobs to POST /jobs/batch
            </button>
          </form>
        )}

        {/* Error / Success feedback */}
        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                {"jobId" in result
                  ? "Job Enqueued Successfully"
                  : `Accepted ${result.totalAccepted} / ${result.totalReceived} Jobs`}
              </div>
              <button
                type="button"
                onClick={onGoToJobs}
                className="text-xs font-medium text-emerald-200 underline underline-offset-2 hover:text-white"
              >
                View in Jobs Explorer →
              </button>
            </div>
            <pre className="mt-2.5 max-h-36 overflow-auto rounded-lg bg-black/30 p-3 font-mono text-[11px] text-emerald-100/90">
              {JSON.stringify(result, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {/* Live Consistent Hash Routing Preview */}
      <div className="space-y-4 lg:col-span-2">
        <div className="rounded-2xl border border-white/[0.07] bg-[#0f1218]/90 p-5">
          <div className="mb-3 flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">
              Consistent-Hash Routing Preview
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-zinc-400">
            Matches <code className="font-mono text-zinc-300">shared/utils/partition.ts</code>{" "}
            exactly. Same <code className="font-mono text-zinc-300">userId</code> always routes
            to the same partition to preserve per-user ordering.
          </p>

          <div className="mt-4 space-y-2.5 rounded-xl border border-white/[0.06] bg-[#07090d] p-4 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-zinc-500">input userId</span>
              <span className="text-zinc-100">&quot;{safeUser}&quot;</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">hashString()</span>
              <span className="text-amber-300">{hashVal}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">hash % 4</span>
              <span className="text-indigo-300">partition {partitionNum}</span>
            </div>
            <div className="border-t border-white/[0.07] pt-2.5">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                Target Redis List Key
              </div>
              <div className="mt-1 text-emerald-300">{targetQueue}</div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-4 gap-2">
            {[0, 1, 2, 3].map((p) => {
              const active = p === partitionNum;
              return (
                <div
                  key={p}
                  className={`rounded-xl border px-2 py-3 text-center font-mono text-xs transition ${
                    active
                      ? "border-indigo-400/50 bg-indigo-500/20 text-white shadow-lg shadow-indigo-500/15"
                      : "border-white/[0.06] bg-white/[0.02] text-zinc-500"
                  }`}
                >
                  <div className="text-[10px] opacity-70">part</div>
                  <div className="text-sm font-semibold">{p}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#0f1218]/90 p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Traffic Guards Enabled
          </h3>
          <ul className="mt-3 space-y-2.5 text-xs text-zinc-400">
            <li className="flex justify-between">
              <span>Token Bucket Rate Limit</span>
              <span className="font-mono text-zinc-200">100 cap · 10/s</span>
            </li>
            <li className="flex justify-between">
              <span>Backpressure Soft Delay</span>
              <span className="font-mono text-zinc-200">&gt; 5,000 queued</span>
            </li>
            <li className="flex justify-between">
              <span>Backpressure Hard Reject</span>
              <span className="font-mono text-zinc-200">&gt; 8,000 (429)</span>
            </li>
            <li className="flex justify-between">
              <span>Exactly-Once Guarantee</span>
              <span className="font-mono text-zinc-200">DB + Lock + Key</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
