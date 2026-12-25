import { Request, Response } from "express";
import { metrics } from "../../shared/metrics/metrics";
import {
  register,
  updateMetricsFromRedis,
} from "../../shared/metrics/prometheus";
import { redisClient } from "../../shared/redis/redisClient";
import { getActiveWorkers } from "../../shared/cluster/workerRegistry";
import prisma from "../dbclient";

const PRIORITIES = ["high", "medium", "low"] as const;
const PARTITIONS_PER_PRIORITY = 4;

let cachedMetrics: any = null;
let lastFetchTime = 0;

const CACHE_TTL = 3000; // 3 seconds

export async function getMetrics(req: Request, res: Response) {
  try {
    const now = Date.now();

    // Step 1: Check cache
    if (cachedMetrics && now - lastFetchTime < CACHE_TTL) {
      return res.status(200).json({
        success: true,
        data: cachedMetrics,
        cached: true,
      });
    }

    // Step 2: Fetch fresh data
    const data = await metrics.getMetrics();

    // Step 3: Store in cache
    cachedMetrics = data;
    lastFetchTime = now;

    // Step 4: Return response
    return res.status(200).json({
      success: true,
      data,
      cached: false,
    });
  } catch (error) {
    console.error("Metrics error:", error);

    return res.status(503).json({
      success: false,
      message: "Metrics unavailable",
    });
  }
}

export async function getPrometheusMetrics(req: Request, res: Response) {
  try {
    // Sync Redis -> Prometheus Gauges
    await updateMetricsFromRedis();

    res.set("Content-Type", register.contentType);

    res.end(await register.metrics());
  } catch (error) {
    console.error("Prometheus metrics error:", error);

    res.status(503).send("Metrics unavailable");
  }
}

export async function getOverviewMetrics(req: Request, res: Response) {
  try {
    const queueDefs = PRIORITIES.flatMap((priority) =>
      Array.from({ length: PARTITIONS_PER_PRIORITY }, (_, partition) => ({
        name: `${priority}_priority_queue:${partition}`,
        priority,
        partition,
      })),
    );

    const [redisMetrics, activeWorkers, alertState, queues, dbGrouped] =
      await Promise.all([
        metrics.getMetrics(),
        getActiveWorkers(),
        redisClient.get("alert:failure_spike"),
        Promise.all(
          queueDefs.map(async (q) => {
            const ownerKey = `partition_owner:${q.name}`;
            const [depth, owner, leaseTtl] = await Promise.all([
              redisClient.lLen(q.name),
              redisClient.get(ownerKey),
              redisClient.ttl(ownerKey),
            ]);
            return {
              ...q,
              depth,
              owner: owner || null,
              leaseTtl: leaseTtl > 0 ? leaseTtl : 0,
            };
          }),
        ),
        prisma.job
          .groupBy({ by: ["status"], _count: { status: true } })
          .catch(() => []),
      ]);

    const dbCounts: Record<string, number> = {
      QUEUED: 0,
      PROCESSING: 0,
      COMPLETED: 0,
      DLQ: 0,
    };
    for (const row of dbGrouped) {
      dbCounts[row.status] = row._count.status;
    }

    const totalQueueDepth = queues.reduce((sum, q) => sum + q.depth, 0);

    return res.status(200).json({
      success: true,
      timestamp: new Date().toISOString(),
      metrics: redisMetrics,
      activeWorkers,
      alertState: alertState || "ok",
      queues,
      totalQueueDepth,
      dbCounts,
      backpressure: {
        softThreshold: 5000,
        hardThreshold: 8000,
        status:
          totalQueueDepth > 8000
            ? "rejecting"
            : totalQueueDepth > 5000
              ? "slowing"
              : "normal",
      },
    });
  } catch (error) {
    console.error("Overview metrics error:", error);
    return res.status(503).json({
      success: false,
      message: "Overview metrics unavailable",
    });
  }
}
