// R2 upload via the Cloudflare Worker presigned-URL flow. The browser never holds
// R2 credentials: it asks the Worker for a short-lived PUT URL, then uploads the
// blob straight to R2. Objects land at recordings/{path} (the Worker prepends the
// prefix), so `path` here is {PROLIFIC_PID}/{filename} — matching the file_path
// recorded in trial metadata (§6h).

const WORKER_URL = import.meta.env.VITE_R2_WORKER_URL ?? '';

/** Object path within a participant's folder, e.g. "P001abc/fuck_2_067.wav". */
export function storagePath(prolificPid: string, name: string): string {
  return `${prolificPid}/${name}`;
}

/**
 * Ask the Worker for the client IP it sees (CF-Connecting-IP). Best-effort: used
 * to log who accepted the participation agreement. Returns null if the Worker is
 * unconfigured or unreachable so consent never blocks on it.
 */
export async function fetchClientIp(): Promise<string | null> {
  if (!WORKER_URL) return null;
  try {
    const res = await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'whoami' }),
    });
    if (!res.ok) return null;
    const { clientIp } = (await res.json()) as { clientIp?: string | null };
    return clientIp ?? null;
  } catch {
    return null;
  }
}

/**
 * Upload one blob to R2. Throws on any failure so the caller's retry/cache layer
 * can decide what to do. Two hops: presign (POST to Worker) then PUT to R2.
 */
export async function uploadToR2(path: string, blob: Blob, contentType: string): Promise<void> {
  if (!WORKER_URL) throw new Error('VITE_R2_WORKER_URL is not configured');

  const presign = await fetch(WORKER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filePath: path, contentType }),
  });
  if (!presign.ok) throw new Error(`presign failed: ${presign.status}`);

  const { url } = (await presign.json()) as { url: string };
  if (!url) throw new Error('presign response missing url');

  // The presigned URL was signed for this exact Content-Type; it must match.
  const put = await fetch(url, {
    method: 'PUT',
    body: blob,
    headers: { 'Content-Type': contentType },
  });
  if (!put.ok) throw new Error(`R2 PUT failed: ${put.status}`);
}
