import type { Priority } from "./types";

const NUM_PARTITIONS = 4;

/**
 * Exact mirror of Backend/shared/utils/partition.ts
 * Used to preview consistent-hash routing live in the UI.
 */
export function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getPartitionNumber(userId: string): number {
  return hashString(userId) % NUM_PARTITIONS;
}

export function getPartitionedQueue(priority: Priority | string, userId: string): string {
  const normalized = priority.toLowerCase();
  const partition = getPartitionNumber(userId);
  return `${normalized}_priority_queue:${partition}`;
}
