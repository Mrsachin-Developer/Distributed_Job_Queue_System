import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Sparkles, Wifi } from "lucide-react";
import type {
  ActiveTab,
  CreateBatchResponse,
  CreateJobPayload,
  CreateJobResponse,
  JobRecord,
  JobStatus,
  OverviewResponse,
  Priority,
  ThroughputPoint,
} from "./lib/types";
import {
  fetchJobs,
  fetchOverview,
  fetchRawJsonMetrics,
  fetchRawPrometheus,
  getApiUrl,
  submitBatchJobs,
  submitJob,
} from "./lib/api";
import { DemoStore } from "./lib/demoData";
import { TopNav } from "./components/TopNav";
import { OverviewView } from "./components/OverviewView";
import { JobsView } from "./components/JobsView";
import { EnqueueView } from "./components/EnqueueView";
import { ArchitectureView } from "./components/ArchitectureView";
import { JobInspectorDrawer } from "./components/JobInspectorDrawer";

const EMPTY_COUNTS: Record<JobStatus, number> = {
  QUEUED: 0,
  PROCESSING: 0,
  COMPLETED: 0,
  DLQ: 0,
};

function formatClock(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [mode, setMode] = useState<"live" | "demo" | "offline">("live");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [history, setHistory] = useState<ThroughputPoint[]>([]);
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [counts, setCounts] = useState<Record<JobStatus, number>>(EMPTY_COUNTS);
  const [selectedJob, setSelectedJob] = useState<JobRecord | null>(null);

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const demoRef = useRef<DemoStore | null>(null);
  if (!demoRef.current) {
    demoRef.current = new DemoStore();
  }

  const pushHistory = useCallback((ov: OverviewResponse) => {
    setHistory((prev) => {
      const next: ThroughputPoint = {
        time: formatClock(),
        processed: ov.metrics.totals.processed,
        depth: ov.totalQueueDepth,
        failed: ov.metrics.totals.failed,
      };
      return [...prev.slice(-19), next];
    });
  }, []);

  const refreshData = useCallback(
    async (overrideMode?: "live" | "demo") => {
      const effectiveMode = overrideMode ?? (mode === "demo" ? "demo" : "live");
      setIsRefreshing(true);

      try {
        if (effectiveMode === "demo") {
          const store = demoRef.current!;
          store.tick();
          const ov = store.getOverview();
          const jobRes = store.getJobs({
            status: statusFilter,
            priority: priorityFilter,
            search: searchQuery,
          });
          setOverview(ov);
          pushHistory(ov);
          setJobs(jobRes.jobs);
          setCounts(jobRes.counts);
          setMode("demo");
          setErrorMessage(null);
          setLastUpdated(formatClock());
          return;
        }

        const [ov, jobRes] = await Promise.all([
          fetchOverview(),
          fetchJobs({
            status: statusFilter,
            priority: priorityFilter,
            search: searchQuery,
            limit: 60,
          }),
        ]);

        setOverview(ov);
        pushHistory(ov);
        setJobs(jobRes.jobs);
        setCounts(jobRes.counts);
        setMode("live");
        setErrorMessage(null);
        setLastUpdated(formatClock());
      } catch (err) {
        setMode("offline");
        setErrorMessage(
          err instanceof Error ? err.message : "Could not reach backend API",
        );
      } finally {
        setIsRefreshing(false);
      }
    },
    [mode, priorityFilter, pushHistory, searchQuery, statusFilter],
  );

  // Seed a small history when switching into Demo Mode so the chart looks rich immediately
  const activateDemoMode = useCallback(() => {
    const store = demoRef.current!;
    const ov = store.getOverview();
    const now = Date.now();
    const seed: ThroughputPoint[] = Array.from({ length: 12 }, (_, i) => ({
      time: new Date(now - (12 - i) * 3000).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
      processed: ov.metrics.totals.processed - (12 - i) * 3,
      depth: Math.max(4, ov.totalQueueDepth + Math.round(Math.sin(i * 0.8) * 6)),
      failed: ov.metrics.totals.failed,
    }));
    setHistory(seed);
    setMode("demo");
    setErrorMessage(null);
    void refreshData("demo");
  }, [refreshData]);

  // Initial fetch + re-fetch on filter changes
  useEffect(() => {
    void refreshData(mode === "demo" ? "demo" : "live");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, priorityFilter, searchQuery]);

  // Auto-polling every 3s
  useEffect(() => {
    if (!autoRefresh || mode === "offline") return;
    const id = window.setInterval(() => {
      void refreshData();
    }, 3000);
    return () => window.clearInterval(id);
  }, [autoRefresh, mode, refreshData]);

  async function handleSubmitSingle(
    payload: CreateJobPayload,
  ): Promise<CreateJobResponse> {
    if (mode === "demo") {
      const res = demoRef.current!.createJob(payload);
      await refreshData("demo");
      return res;
    }
    const res = await submitJob(payload);
    await refreshData("live");
    return res;
  }

  async function handleSubmitBatch(body: {
    userId: string;
    jobs: Array<{
      type: string;
      priority: Priority;
      payload: Record<string, unknown>;
      maxRetries?: number;
    }>;
  }): Promise<CreateBatchResponse> {
    if (mode === "demo") {
      const res = demoRef.current!.createBatch(body);
      await refreshData("demo");
      return res;
    }
    const res = await submitBatchJobs(body);
    await refreshData("live");
    return res;
  }

  async function handleLoadPrometheus(): Promise<string> {
    if (mode === "demo") {
      return demoRef.current!.getPrometheusSample();
    }
    return fetchRawPrometheus();
  }

  async function handleLoadJsonMetrics(): Promise<unknown> {
    if (mode === "demo") {
      return {
        success: true,
        cached: false,
        data: demoRef.current!.getOverview().metrics,
      };
    }
    return fetchRawJsonMetrics();
  }

  function handleViewJobs(status?: string) {
    setStatusFilter(status || "ALL");
    setActiveTab("jobs");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        mode={mode}
        autoRefresh={autoRefresh}
        onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
        onManualRefresh={() => void refreshData()}
        isRefreshing={isRefreshing}
        onSwitchMode={(next) => {
          if (next === "demo") {
            activateDemoMode();
          } else {
            setHistory([]);
            setMode("live");
            void refreshData("live");
          }
        }}
        onApiUrlSaved={() => {
          setHistory([]);
          setMode("live");
          void refreshData("live");
        }}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {/* Offline Banner */}
        {mode === "offline" && (
          <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="text-xs leading-relaxed text-amber-100/90">
                <span className="font-semibold text-amber-200">
                  Backend unreachable at{" "}
                  <code className="font-mono">{getApiUrl()}</code>
                </span>
                <p className="mt-0.5 text-amber-200/75">
                  {errorMessage ? `${errorMessage}. ` : ""}
                  Start your API server locally, point Settings to a deployed URL, or explore
                  the UI right now with interactive demo data.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={() => void refreshData("live")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/[0.12]"
              >
                <Wifi className="h-3.5 w-3.5" />
                Retry
              </button>
              <button
                onClick={activateDemoMode}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-400"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Try Demo Mode
              </button>
            </div>
          </div>
        )}

        {/* Subtle Demo Banner */}
        {mode === "demo" && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/25 bg-indigo-500/[0.08] px-4 py-2.5 text-xs text-indigo-200">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
              <span>
                <strong>Interactive Demo Mode</strong> — simulated in-browser queues &amp;
                workers. Switch to Live API anytime from the top bar.
              </span>
            </div>
            <button
              onClick={() => {
                setHistory([]);
                setMode("live");
                void refreshData("live");
              }}
              className="rounded-md border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-100 hover:bg-indigo-500/25"
            >
              Connect Live API
            </button>
          </div>
        )}

        {/* Active View */}
        {activeTab === "overview" && (
          <OverviewView
            overview={overview}
            history={history}
            onQuickEnqueue={() => setActiveTab("enqueue")}
            onViewJobs={handleViewJobs}
          />
        )}

        {activeTab === "jobs" && (
          <JobsView
            jobs={jobs}
            counts={counts}
            statusFilter={statusFilter}
            priorityFilter={priorityFilter}
            searchQuery={searchQuery}
            onStatusFilterChange={setStatusFilter}
            onPriorityFilterChange={setPriorityFilter}
            onSearchQueryChange={setSearchQuery}
            onSelectJob={setSelectedJob}
            onEnqueueClick={() => setActiveTab("enqueue")}
          />
        )}

        {activeTab === "enqueue" && (
          <EnqueueView
            onSubmitSingle={handleSubmitSingle}
            onSubmitBatch={handleSubmitBatch}
            onGoToJobs={() => handleViewJobs("ALL")}
          />
        )}

        {activeTab === "architecture" && (
          <ArchitectureView
            onLoadPrometheus={handleLoadPrometheus}
            onLoadJsonMetrics={handleLoadJsonMetrics}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.06] py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-[11px] text-zinc-500 sm:px-6">
          <span>
            QueueForge · Built for{" "}
            <strong className="font-medium text-zinc-400">
              Distributed Job Queue System
            </strong>{" "}
            (Express · Redis · PostgreSQL · Prisma · Prometheus)
          </span>
          <span className="font-mono">
            {lastUpdated ? `Last synced ${lastUpdated}` : "Waiting for sync"}
            {autoRefresh && mode !== "offline" ? " · 3s poll" : ""}
          </span>
        </div>
      </footer>

      <JobInspectorDrawer job={selectedJob} onClose={() => setSelectedJob(null)} />
    </div>
  );
}
