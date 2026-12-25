export type Priority = "high" | "medium" | "low";
export type DbPriority = "HIGH" | "MEDIUM" | "LOW";
export type JobStatus = "QUEUED" | "PROCESSING" | "COMPLETED" | "DLQ";

export interface JobRecord {
  id: string;
  userId: string;
  type: string;
  priority: DbPriority;
  status: JobStatus;
  payload: Record<string, unknown>;
  attempts: number;
  maxRetries: number;
  workerId: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
}

export interface QueuePartition {
  name: string;
  priority: Priority;
  partition: number;
  depth: number;
  owner: string | null;
  leaseTtl: number;
}

export interface RedisMetricsSnapshot {
  processed: Record<string, string>;
  failed: Record<string, string>;
  dlq: Record<string, string>;
  retry: Record<string, string>;
  processing: Record<string, string>;
  totals: {
    processed: number;
    failed: number;
    dlq: number;
    retry: number;
  };
}

export interface OverviewResponse {
  success: boolean;
  timestamp: string;
  metrics: RedisMetricsSnapshot;
  activeWorkers: string[];
  alertState: string;
  queues: QueuePartition[];
  totalQueueDepth: number;
  dbCounts: Record<JobStatus, number>;
  backpressure: {
    softThreshold: number;
    hardThreshold: number;
    status: "normal" | "slowing" | "rejecting";
  };
}

export interface JobsResponse {
  jobs: JobRecord[];
  counts: Record<JobStatus, number>;
  total: number;
}

export interface CreateJobPayload {
  userId: string;
  type: string;
  priority: Priority;
  payload: Record<string, unknown>;
  maxRetries: number;
}

export interface CreateJobResponse {
  jobId: string;
  status: string;
  userId: string;
  priority: Priority;
}

export interface CreateBatchResponse {
  message: string;
  totalReceived: number;
  totalAccepted: number;
  totalFailed: number;
  jobs: Array<{ jobId: string; priority: Priority }>;
}

export interface ThroughputPoint {
  time: string;
  processed: number;
  depth: number;
  failed: number;
}

export type ActiveTab = "overview" | "jobs" | "enqueue" | "architecture";
