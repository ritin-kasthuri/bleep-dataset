import { uploadToR2 } from './r2';
import { putPending, deletePending, getAllPending, countPending } from './idb';

// Durable upload queue. Contract: callers hand us a path + bytes and we promise
// the data is persisted to IndexedDB synchronously-ish before any network work,
// then uploaded to Cloudflare R2 (via the presigning Worker) with retries. The
// recording flow never blocks on, nor is interrupted by, upload outcomes
// (§6i, §4 connection-lost handling).

const MAX_ATTEMPTS = 3;
const inFlight = new Set<string>();

export class Uploader {
  private flushing = false;

  constructor() {
    // Opportunistically drain the queue whenever connectivity returns.
    window.addEventListener('online', () => void this.flush());
  }

  /**
   * Persist to IDB, then kick off a background upload. Resolves once the item is
   * durably cached locally — NOT once it reaches Firebase. The flow can proceed
   * immediately; the network catches up on its own.
   */
  async enqueue(path: string, blob: Blob, contentType: string): Promise<void> {
    await putPending({ path, blob, contentType, createdAt: Date.now() });
    void this.tryUpload(path, blob, contentType);
  }

  /** Convenience for JSON artefacts (demographics, session metadata). */
  async enqueueJson(path: string, data: unknown): Promise<void> {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    await this.enqueue(path, blob, 'application/json');
  }

  private async tryUpload(
    path: string,
    blob: Blob,
    contentType: string,
    attempts = MAX_ATTEMPTS
  ): Promise<boolean> {
    if (inFlight.has(path)) return false;
    inFlight.add(path);
    try {
      for (let i = 0; i < attempts; i++) {
        try {
          await uploadToR2(path, blob, contentType);
          await deletePending(path);
          return true;
        } catch (err) {
          // Silent retry with linear backoff; never surface to the participant.
          if (i < attempts - 1) await delay(500 * (i + 1));
          else console.warn('[upload] giving up for now, cached locally:', path, err);
        }
      }
      return false;
    } finally {
      inFlight.delete(path);
    }
  }

  /**
   * Attempt every cached item once (with internal retries). Used at session end
   * and on reconnect. Returns the count still pending afterwards.
   */
  async flush(): Promise<number> {
    if (this.flushing) return this.pendingCount();
    this.flushing = true;
    try {
      const pending = await getAllPending();
      for (const item of pending) {
        await this.tryUpload(item.path, item.blob, item.contentType);
      }
      return this.pendingCount();
    } finally {
      this.flushing = false;
    }
  }

  pendingCount(): Promise<number> {
    return countPending();
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
