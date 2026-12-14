import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

// BLEEP upload Worker. Issues short-lived presigned PUT URLs so the recording
// page can upload WAV/JSON straight to R2 without ever holding R2 credentials.
// Flow: page POSTs {filePath, contentType} -> Worker returns {url} -> page PUTs
// the blob to that url. Objects land at recordings/{filePath} in the bucket.

const MAX_BYTES = 3 * 1024 * 1024; // generous cap; a 2.5 s WAV is ~240 KB
const ALLOWED_EXTENSIONS = ['.wav', '.json'];

// Origins allowed to read the presign response. ALLOWED_ORIGIN (the canonical
// custom domain) plus the Firebase default *.web.app URL the same build is also
// served from, plus local dev ports. Presigned URLs are time-limited, so this is
// not a meaningful exposure.
const EXTRA_ORIGINS = [
  // 'https://<your-firebase-site>.web.app',
  // 'https://<your-firebase-site>.firebaseapp.com',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:3000',
  'http://localhost:5000',
];

function resolveOrigin(request, env) {
  const allowed = new Set([env.ALLOWED_ORIGIN, ...EXTRA_ORIGINS]);
  const origin = request.headers.get('Origin');
  return origin && allowed.has(origin) ? origin : env.ALLOWED_ORIGIN;
}

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '3600',
    Vary: 'Origin',
  };
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...cors(origin) },
  });
}

export default {
  async fetch(request, env) {
    const origin = resolveOrigin(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    if (request.method !== 'POST') {
      return json({ error: 'Method not allowed' }, 405, origin);
    }

    try {
      const body = await request.json();

      // `whoami`: return the client IP as Cloudflare sees it, so the consent
      // screen can log it as evidence of who accepted the agreement (§ consent
      // evidence log). No R2 work, no persistence here — the page folds the value
      // into session_metadata.json.
      if (body && body.action === 'whoami') {
        return json({ clientIp: request.headers.get('CF-Connecting-IP') ?? null }, 200, origin);
      }

      const { filePath, contentType } = body;

      // --- Validate filePath: {PROLIFIC_PID}/{filename}.(wav|json) ---
      if (!filePath || typeof filePath !== 'string') {
        return json({ error: 'filePath is required' }, 400, origin);
      }
      if (!ALLOWED_EXTENSIONS.some((ext) => filePath.endsWith(ext))) {
        return json({ error: 'Only .wav and .json files are allowed' }, 400, origin);
      }
      // No traversal, no leading slash, must have a participant-ID folder.
      if (filePath.includes('..') || filePath.startsWith('/')) {
        return json({ error: 'Invalid filePath' }, 400, origin);
      }
      const parts = filePath.split('/');
      if (parts.length < 2 || parts[0].length === 0 || parts.some((p) => p.length === 0)) {
        return json({ error: 'filePath must include participant ID folder' }, 400, origin);
      }

      const type = contentType === 'application/json' ? 'application/json' : 'audio/wav';

      const client = new S3Client({
        region: 'auto',
        endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: env.R2_ACCESS_KEY_ID,
          secretAccessKey: env.R2_SECRET_ACCESS_KEY,
        },
        // AWS SDK v3 (>=3.729) injects CRC32 checksum params into presigned URLs
        // by default. A plain browser/curl PUT can't satisfy them, so R2 returns
        // AccessDenied. Disable unless explicitly required.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      });

      const command = new PutObjectCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: `recordings/${filePath}`,
        ContentType: type,
        ContentLength: undefined, // enforced client-side; cap documented below
      });

      const url = await getSignedUrl(client, command, { expiresIn: 300 }); // 5 min

      return json({ url, key: `recordings/${filePath}`, maxBytes: MAX_BYTES }, 200, origin);
    } catch (err) {
      // Avoid leaking internals to the client; log for `wrangler tail`.
      console.error('presign error:', err);
      return json({ error: 'Internal server error' }, 500, origin);
    }
  },
};
