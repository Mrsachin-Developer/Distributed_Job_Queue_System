import type {
  CreateBatchResponse,
  CreateJobPayload,
  CreateJobResponse,
  JobRecord,
  JobsResponse,
  OverviewResponse,
  Priority,
} from "./types";

const API_URL_STORAGE_KEY = "queueforge_api_url";

export function getDefaultApiUrl(): string {
  const envUrl = import.meta.env.VITE_API_URL as string | undefined;
  return (envUrl && envUrl.trim() ? envUrl.trim() : "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
}

export function getApiUrl(): string {
  try {
    const saved = window.localStorage.getItem(API_URL_STORAGE_KEY);
    if (saved && saved.trim()) {
      return saved.trim().replace(/\/+$/, "");
    }
  } catch {
    // ignore storage errors
  }
  return getDefaultApiUrl();
}

export function setApiUrl(url: string): void {
  const cleaned = url.trim().replace(/\/+$/, "");
  try {
    if (!cleaned || cleaned === getDefaultApiUrl()) {
      window.localStorage.removeItem(API_URL_STORAGE_KEY);
    } else {
      window.localStorage.setItem(API_URL_STORAGE_KEY, cleaned);
    }
  } catch {
    // ignore storage errors
  }
}

async function fetchJson<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 7000,
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${getApiUrl()}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });

    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { message: text };
    }

    if (!res.ok) {
      const msg =
        (data && typeof data === "object" && "message" in data
          ? String((data as { message: unknown }).message)
          : `Request failed with HTTP ${res.status}`);
      const error = new Error(msg) as Error & { status?: number; retryAfter?: string | null };
      error.status = res.status;
      error.retryAfter = res.headers.get("Retry-After");
      throw error;
    }

    return data as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkHealth(): Promise<{ status: string }> {
  return fetchJson<{ status: string }>("/health", {}, 4000);
}

export async function fetchOverview(): Promise<OverviewResponse> {
  return fetchJson<OverviewResponse>("/metrics/overview");
}

export async function fetchJobs(params: {
  status?: string;
  priority?: string;
  search?: string;
  limit?: number;
}): Promise<JobsResponse> {
  const qs = new URLSearchParams();
  if (params.status && params.status !== "ALL") qs.set("status", params.status);
  if (params.priority && params.priority !== "ALL") qs.set("priority", params.priority);
  if (params.search && params.search.trim()) qs.set("search", params.search.trim());
  qs.set("limit", String(params.limit ?? 60));
  return fetchJson<JobsResponse>(`/jobs?${qs.toString()}`);
}

export async function fetchJobById(id: string): Promise<{ job: JobRecord }> {
  return fetchJson<{ job: JobRecord }>(`/jobs/${encodeURIComponent(id)}`);
}

export async function submitJob(payload: CreateJobPayload): Promise<CreateJobResponse> {
  return fetchJson<CreateJobResponse>("/jobs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function submitBatchJobs(body: {
  userId: string;
  jobs: Array<{
    type: string;
    priority: Priority;
    payload: Record<string, unknown>;
    maxRetries?: number;
  }>;
}): Promise<CreateBatchResponse> {
  return fetchJson<CreateBatchResponse>("/jobs/batch", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function fetchRawPrometheus(): Promise<string> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`${getApiUrl()}/metrics`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchRawJsonMetrics(): Promise<unknown> {
  return fetchJson<unknown>("/metrics/json");
}
