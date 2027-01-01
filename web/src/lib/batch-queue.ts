/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import type { Entry, Output } from "./file-utils";

export type QueueStatus = "queued" | "processing" | "done" | "error" | "cancelled";

export type QueueItemState = {
  id: string;
  name: string;
  size: number;
  index: number;
  status: QueueStatus;
  message: string;
  output?: Output;
  error?: string;
  durationMs?: number;
};

export type BatchQueueSnapshot = {
  total: number;
  completed: number;
  failed: number;
  cancelled: number;
  activeIndex: number;
  percent: number;
  items: QueueItemState[];
};

export type BatchQueueOptions = {
  entries: Entry[];
  signal: AbortSignal;
  onUpdate?: (snapshot: BatchQueueSnapshot) => void;
  cleanupBetweenItems?: () => void | Promise<void>;
  yieldBetweenItems?: boolean;
  processItem: (
    entry: Entry,
    index: number,
    reportItemProgress: (message: string) => void,
    signal: AbortSignal
  ) => Promise<Output | Output[]>;
};

function makeSnapshot(items: QueueItemState[], activeIndex: number): BatchQueueSnapshot {
  let completed = 0;
  let failed = 0;
  let cancelled = 0;
  for (const item of items) {
    if (item.status === "done") completed++;
    else if (item.status === "error") failed++;
    else if (item.status === "cancelled") cancelled++;
  }
  const settled = completed + failed + cancelled;
  const percent = items.length === 0 ? 0 : Math.min(100, Math.round((settled / items.length) * 100));
  return {
    total: items.length,
    completed,
    failed,
    cancelled,
    activeIndex,
    percent,
    items: items.map(item => ({ ...item })),
  };
}

/**
 * Yields to the browser event loop and releases transient memory references between files
 * so large multi-file batches keep the UI responsive and avoid WebView OOM spikes.
 */
async function releaseBetweenItems(customCleanup?: () => void | Promise<void>, shouldYield = true) {
  if (customCleanup) await customCleanup();
  if (shouldYield) {
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  }
}

/**
 * Resilient Batch-Processing Queue Manager:
 * - Tracks granular per-file states (queued -> processing -> done | error | cancelled)
 * - Isolates per-file errors so a single corrupt file never crashes the rest of the batch
 * - Cleans up transient memory and yields between files
 * - Propagates user-triggered AbortSignal cancellation cleanly
 */
export async function runBatchQueue(options: BatchQueueOptions): Promise<{
  items: Output[];
  errors: string[];
  queue: BatchQueueSnapshot;
  aborted: boolean;
}> {
  const { entries, signal, onUpdate, cleanupBetweenItems, yieldBetweenItems = true, processItem } = options;

  const states: QueueItemState[] = entries.map((entry, index) => ({
    id: entry.id,
    name: entry.file.name,
    size: entry.file.size,
    index,
    status: "queued",
    message: "Queued",
  }));

  const outputs: Output[] = [];
  const errors: string[] = [];

  const publish = (activeIndex: number) => {
    onUpdate?.(makeSnapshot(states, activeIndex));
  };

  publish(-1);

  for (let i = 0; i < entries.length; i++) {
    if (signal.aborted) {
      for (let rest = i; rest < states.length; rest++) {
        states[rest].status = "cancelled";
        states[rest].message = "Cancelled";
      }
      publish(-1);
      return { items: outputs, errors, queue: makeSnapshot(states, -1), aborted: true };
    }

    const entry = entries[i];
    const started = Date.now();
    states[i].status = "processing";
    states[i].message = `Processing ${i + 1} of ${entries.length}…`;
    publish(i);

    try {
      const produced = await processItem(
        entry,
        i,
        (msg: string) => {
          if (states[i].status === "processing") {
            states[i].message = msg;
            publish(i);
          }
        },
        signal
      );

      if (signal.aborted) {
        states[i].status = "cancelled";
        states[i].message = "Cancelled";
        for (let rest = i + 1; rest < states.length; rest++) {
          states[rest].status = "cancelled";
          states[rest].message = "Cancelled";
        }
        publish(-1);
        return { items: outputs, errors, queue: makeSnapshot(states, -1), aborted: true };
      }

      const list = Array.isArray(produced) ? produced : [produced];
      for (const out of list) outputs.push(out);
      states[i].status = "done";
      states[i].output = list[0];
      states[i].durationMs = Date.now() - started;
      states[i].message = list[0]?.detail || "Done";
    } catch (err) {
      if (signal.aborted) {
        states[i].status = "cancelled";
        states[i].message = "Cancelled";
        for (let rest = i + 1; rest < states.length; rest++) {
          states[rest].status = "cancelled";
          states[rest].message = "Cancelled";
        }
        publish(-1);
        return { items: outputs, errors, queue: makeSnapshot(states, -1), aborted: true };
      }
      // Graceful error isolation: record per-item error and continue processing remaining files!
      const reason = err instanceof Error ? err.message : "Could not process this file.";
      const formatted = reason.startsWith(entry.file.name + " · ") ? reason : `${entry.file.name} · ${reason}`;
      states[i].status = "error";
      states[i].error = reason;
      states[i].durationMs = Date.now() - started;
      states[i].message = reason;
      errors.push(formatted);
    }

    publish(i);
    if (i + 1 < entries.length) {
      await releaseBetweenItems(cleanupBetweenItems, yieldBetweenItems);
    }
  }

  const finalSnapshot = makeSnapshot(states, -1);
  onUpdate?.(finalSnapshot);
  return { items: outputs, errors, queue: finalSnapshot, aborted: false };
}
