import type {
  CreateBatchResponse,
  CreateJobPayload,
  CreateJobResponse,
  DbPriority,
  JobRecord,
  JobStatus,
  OverviewResponse,
  Priority,
  QueuePartition,
} from "./types";
import { getPartitionedQueue } from "./partition";

const DEMO_WORKERS = ["worker-node-a1", "worker-node-b2", "worker-node-c3"];
const DEMO_USERS = ["alice", "bob", "acme-corp", "dev-team", "billing-svc", "analytics"];

function randomId(): string {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Math.random().toString(16).slice(2, 10)}-${Math.random().toString(16).slice(2, 6)}-4000-8000-${Math.random().toString(16).slice(2, 14)}`;
}

function makeInitialJobs(): JobRecord[] {
  const now = Date.now();
  const templates: Array<{
    type: string;
    priority: DbPriority;
    status: JobStatus;
    userId: string;
    payload: Record<string, unknown>;
    attempts: number;
    workerId: string | null;
    errorMessage: string | null;
    ageMs: number;
    durationMs?: number;
  }> = [
    {
      type: "EMAIL",
      priority: "HIGH",
      status: "PROCESSING",
      userId: "alice",
      payload: { to: "alice@example.com", subject: "Security alert: new login" },
      attempts: 1,
      workerId: DEMO_WORKERS[0],
      errorMessage: null,
      ageMs: 2200,
    },
    {
      type: "IMAGE",
      priority: "HIGH",
      status: "PROCESSING",
      userId: "acme-corp",
      payload: { file: "hero-banner-4k.png", resize: "1920x1080" },
      attempts: 1,
      workerId: DEMO_WORKERS[1],
      errorMessage: null,
      ageMs: 4100,
    },
    {
      type: "EMAIL",
      priority: "HIGH",
      status: "COMPLETED",
      userId: "billing-svc",
      payload: { to: "finance@acme.io", subject: "Invoice #4821 paid" },
      attempts: 1,
      workerId: DEMO_WORKERS[0],
      errorMessage: null,
      ageMs: 18000,
      durationMs: 2040,
    },
    {
      type: "IMAGE",
      priority: "MEDIUM",
      status: "QUEUED",
      userId: "bob",
      payload: { file: "avatar-293.jpg", format: "webp" },
      attempts: 0,
      workerId: null,
      errorMessage: null,
      ageMs: 6500,
    },
    {
      type: "EMAIL",
      priority: "LOW",
      status: "QUEUED",
      userId: "dev-team",
      payload: { to: "digest@example.com", subject: "Weekly queue summary" },
      attempts: 0,
      workerId: null,
      errorMessage: null,
      ageMs: 9200,
    },
    {
      type: "EMAIL",
      priority: "MEDIUM",
      status: "DLQ",
      userId: "analytics",
      payload: { to: "invalid-recipient", subject: "Export ready" },
      attempts: 3,
      workerId: DEMO_WORKERS[2],
      errorMessage: "SMTP 550: Mailbox unavailable after 3 retries",
      ageMs: 45000,
      durationMs: 6420,
    },
    {
      type: "benchmark",
      priority: "HIGH",
      status: "COMPLETED",
      userId: "alice",
      payload: { run: "load-test-01", seq: 42 },
      attempts: 1,
      workerId: DEMO_WORKERS[1],
      errorMessage: null,
      ageMs: 62000,
      durationMs: 14,
    },
    {
      type: "IMAGE",
      priority: "LOW",
      status: "COMPLETED",
      userId: "bob",
      payload: { file: "thumb-11.png", resize: "256x256" },
      attempts: 2,
      workerId: DEMO_WORKERS[2],
      errorMessage: null,
      ageMs: 85000,
      durationMs: 3120,
    },
  ];

  // Add a few extra completed jobs so the table feels lively
  for (let i = 0; i < 8; i++) {
    const type = i % 3 === 0 ? "IMAGE" : i % 3 === 1 ? "EMAIL" : "benchmark";
    const priority: DbPriority = i % 4 === 0 ? "HIGH" : i % 2 === 0 ? "MEDIUM" : "LOW";
    const userId = DEMO_USERS[i % DEMO_USERS.length];
    templates.push({
      type,
      priority,
      status: "COMPLETED",
      userId,
      payload:
        type === "EMAIL"
          ? { to: `${userId}@example.com`, subject: `Notification #${100 + i}` }
          : type === "IMAGE"
            ? { file: `asset-${200 + i}.png`, quality: 85 }
            : { batch: "demo-seed", idx: i },
      attempts: 1,
      workerId: DEMO_WORKERS[i % DEMO_WORKERS.length],
      errorMessage: null,
      ageMs: 100000 + i * 24000,
      durationMs: type === "benchmark" ? 12 + i : type === "EMAIL" ? 2010 + i * 25 : 2980 + i * 40,
    });
  }

  return templates.map((t) => {
    const createdAt = new Date(now - t.ageMs);
    const startedAt = t.status !== "QUEUED" ? new Date(createdAt.getTime() + 450) : null;
    const completedAt =
      t.status === "COMPLETED" && startedAt
        ? new Date(startedAt.getTime() + (t.durationMs ?? 1200))
        : null;
    const failedAt =
      t.status === "DLQ" && startedAt
        ? new Date(startedAt.getTime() + (t.durationMs ?? 4500))
        : null;
    const updatedAt = completedAt || failedAt || startedAt || createdAt;

    return {
      id: randomId(),
      userId: t.userId,
      type: t.type,
      priority: t.priority,
      status: t.status,
      payload: t.payload,
      attempts: t.attempts,
      maxRetries: 3,
      workerId: t.workerId,
      errorMessage: t.errorMessage,
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
      startedAt: startedAt ? startedAt.toISOString() : null,
      completedAt: completedAt ? completedAt.toISOString() : null,
      failedAt: failedAt ? failedAt.toISOString() : null,
    };
  });
}

export class DemoStore {
  private jobs: JobRecord[] = makeInitialJobs();
  private processedByType: Record<string, number> = {
    EMAIL: 842,
    IMAGE: 519,
    benchmark: 2140,
  };
  private failedByType: Record<string, number> = {
    EMAIL: 18,
    IMAGE: 9,
  };
  private dlqByType: Record<string, number> = {
    EMAIL: 4,
    IMAGE: 1,
  };
  private retryByType: Record<string, number> = {
    EMAIL: 26,
    IMAGE: 14,
  };
  private partitionDepths: Record<string, number> = {
    "high_priority_queue:0": 2,
    "high_priority_queue:1": 0,
    "high_priority_queue:2": 1,
    "high_priority_queue:3": 3,
    "medium_priority_queue:0": 4,
    "medium_priority_queue:1": 2,
    "medium_priority_queue:2": 1,
    "medium_priority_queue:3": 0,
    "low_priority_queue:0": 3,
    "low_priority_queue:1": 5,
    "low_priority_queue:2": 2,
    "low_priority_queue:3": 1,
  };
  private tickCount = 0;

  tick(): void {
    this.tickCount++;
    const now = new Date();

    // Gently simulate jobs flowing through the queue
    const processing = this.jobs.filter((j) => j.status === "PROCESSING");
    if (processing.length > 0 && this.tickCount % 2 === 0) {
      const done = processing[0];
      done.status = "COMPLETED";
      done.completedAt = now.toISOString();
      done.updatedAt = now.toISOString();
      this.processedByType[done.type] = (this.processedByType[done.type] || 0) + 1;
    }

    const queued = this.jobs.filter((j) => j.status === "QUEUED");
    if (queued.length > 0) {
      const next = queued[queued.length - 1];
      next.status = "PROCESSING";
      next.attempts = Math.max(next.attempts, 1);
      next.workerId = DEMO_WORKERS[this.tickCount % DEMO_WORKERS.length];
      next.startedAt = now.toISOString();
      next.updatedAt = now.toISOString();
      const qName = getPartitionedQueue(next.priority, next.userId);
      this.partitionDepths[qName] = Math.max(0, (this.partitionDepths[qName] || 0) - 1);
    }

    // Add gentle ambient activity to metrics
    if (this.tickCount % 2 === 0) {
      this.processedByType.benchmark += Math.floor(Math.random() * 4) + 1;
      const keys = Object.keys(this.partitionDepths);
      const pick = keys[this.tickCount % keys.length];
      const delta = Math.random() > 0.48 ? 1 : -1;
      this.partitionDepths[pick] = Math.max(0, Math.min(18, this.partitionDepths[pick] + delta));
    }
  }

  getOverview(): OverviewResponse {
    const priorities: Priority[] = ["high", "medium", "low"];
    let idx = 0;
    const queues: QueuePartition[] = priorities.flatMap((priority) =>
      [0, 1, 2, 3].map((partition) => {
        const name = `${priority}_priority_queue:${partition}`;
        const owner = DEMO_WORKERS[idx % DEMO_WORKERS.length];
        const leaseTtl = 30 - ((this.tickCount * 3 + idx * 5) % 22);
        idx++;
        return {
          name,
          priority,
          partition,
          depth: this.partitionDepths[name] || 0,
          owner,
          leaseTtl,
        };
      }),
    );

    const dbCounts: Record<JobStatus, number> = {
      QUEUED: 0,
      PROCESSING: 0,
      COMPLETED: 0,
      DLQ: 0,
    };
    const processingByType: Record<string, string> = {};
    for (const j of this.jobs) {
      dbCounts[j.status]++;
      if (j.status === "PROCESSING") {
        processingByType[j.type] = String(Number(processingByType[j.type] || 0) + 1);
      }
    }

    const toStrMap = (m: Record<string, number>) =>
      Object.fromEntries(Object.entries(m).map(([k, v]) => [k, String(v)]));

    const sum = (m: Record<string, number>) =>
      Object.values(m).reduce((acc, n) => acc + n, 0);

    const totalQueueDepth = queues.reduce((s, q) => s + q.depth, 0);

    return {
      success: true,
      timestamp: new Date().toISOString(),
      metrics: {
        processed: toStrMap(this.processedByType),
        failed: toStrMap(this.failedByType),
        dlq: toStrMap(this.dlqByType),
        retry: toStrMap(this.retryByType),
        processing: processingByType,
        totals: {
          processed: sum(this.processedByType),
          failed: sum(this.failedByType),
          dlq: sum(this.dlqByType),
          retry: sum(this.retryByType),
        },
      },
      activeWorkers: DEMO_WORKERS,
      alertState: "ok",
      queues,
      totalQueueDepth,
      dbCounts,
      backpressure: {
        softThreshold: 5000,
        hardThreshold: 8000,
        status: "normal",
      },
    };
  }

  getJobs(params: { status?: string; priority?: string; search?: string }): {
    jobs: JobRecord[];
    counts: Record<JobStatus, number>;
    total: number;
  } {
    const counts: Record<JobStatus, number> = {
      QUEUED: 0,
      PROCESSING: 0,
      COMPLETED: 0,
      DLQ: 0,
    };
    for (const j of this.jobs) {
      counts[j.status]++;
    }

    let filtered = [...this.jobs];
    if (params.status && params.status !== "ALL") {
      filtered = filtered.filter((j) => j.status === params.status);
    }
    if (params.priority && params.priority !== "ALL") {
      filtered = filtered.filter((j) => j.priority === params.priority);
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      filtered = filtered.filter(
        (j) =>
          j.id.toLowerCase().includes(q) ||
          j.userId.toLowerCase().includes(q) ||
          j.type.toLowerCase().includes(q),
      );
    }

    return { jobs: filtered, counts, total: this.jobs.length };
  }

  createJob(payload: CreateJobPayload): CreateJobResponse {
    const id = randomId();
    const now = new Date().toISOString();
    const qName = getPartitionedQueue(payload.priority, payload.userId);
    this.partitionDepths[qName] = (this.partitionDepths[qName] || 0) + 1;

    this.jobs.unshift({
      id,
      userId: payload.userId,
      type: payload.type,
      priority: payload.priority.toUpperCase() as DbPriority,
      status: "QUEUED",
      payload: payload.payload,
      attempts: 0,
      maxRetries: payload.maxRetries || 3,
      workerId: null,
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      completedAt: null,
      failedAt: null,
    });

    return {
      jobId: id,
      status: "QUEUED",
      userId: payload.userId,
      priority: payload.priority,
    };
  }

  createBatch(body: {
    userId: string;
    jobs: Array<{
      type: string;
      priority: Priority;
      payload: Record<string, unknown>;
      maxRetries?: number;
    }>;
  }): CreateBatchResponse {
    const created = body.jobs.map((j) =>
      this.createJob({
        userId: body.userId,
        type: j.type,
        priority: j.priority,
        payload: j.payload,
        maxRetries: j.maxRetries ?? 3,
      }),
    );

    return {
      message: "Batch processing completed (Demo Mode)",
      totalReceived: body.jobs.length,
      totalAccepted: created.length,
      totalFailed: 0,
      jobs: created.map((c) => ({ jobId: c.jobId, priority: c.priority })),
    };
  }

  getPrometheusSample(): string {
    const ov = this.getOverview();
    const lines = [
      "# HELP queue_processed_total Total number of successfully processed jobs",
      "# TYPE queue_processed_total gauge",
      `queue_processed_total ${ov.metrics.totals.processed}`,
      "# HELP queue_failed_total Total number of failed jobs",
      "# TYPE queue_failed_total gauge",
      `queue_failed_total ${ov.metrics.totals.failed}`,
      "# HELP queue_retry_total Total number of retried jobs",
      "# TYPE queue_retry_total gauge",
      `queue_retry_total ${ov.metrics.totals.retry}`,
      "# HELP queue_dlq_total Total number of jobs moved to the dead letter queue",
      "# TYPE queue_dlq_total gauge",
      `queue_dlq_total ${ov.metrics.totals.dlq}`,
      "# HELP queue_active_workers Current number of active workers",
      "# TYPE queue_active_workers gauge",
      `queue_active_workers ${ov.activeWorkers.length}`,
      "# HELP queue_depth Current number of jobs waiting in each queue",
      "# TYPE queue_depth gauge",
      ...ov.queues.map((q) => `queue_depth{queue="${q.name}"} ${q.depth}`),
    ];
    return lines.join("\n");
  }
}
