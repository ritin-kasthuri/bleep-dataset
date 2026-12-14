# BLEEP Recording Interface

Browser-based speech-recording instrument for the **BLEEP** profanity keyword-spotting
dataset. Participants arrive from Prolific and record word list **v1.2**: 49 words +
1 silence prompt, each in two register blocks (**Neutral** then **Expressive**) = 100
recordings. Each take is a 500 ms lead-in + 2 s speak window (2.5 s), triggered by
spacebar, and recordings upload to **Cloudflare R2** as **48 kHz / 16-bit / mono WAV**.
Consent text is Speaker Agreement **v3.0** ([src/agreement.ts](src/agreement.ts)). The page is served from Firebase Hosting
(at the study domain); storage is R2 via a presigning Worker.

Screen flow: Welcome → Consent → Mic
setup → Demographics → Instructions+practice → Recording block → Completion.

## Stack & design rationale

Vanilla **TypeScript + Vite** — no UI framework. The app is fundamentally one
linear state machine with a hard real-time audio loop; a reactive framework's
re-render cycle is a liability around the 60 fps level meter and sample-accurate
2.5 s capture, and buys little for a single-purpose instrument. The audio path is
an isolated plain module over `AudioWorklet`, so UI work can never drop samples.

```
src/
  main.ts / app.ts        bootstrap + screen-flow controller
  state.ts                SessionState (single source of truth)
  config.ts words.ts      tuning constants + the v1.2 word list (49 + silence)
  shuffle.ts              seeded PRNG + 5-window no-repeat ordering
  audio/                  recorder, wav encoder, level meter, QC analysis
  storage/                r2 presign+PUT, IndexedDB buffer, retry uploader
  screens/                one module per storyboard screen
  ui/                     router, DOM helper, env/device detection
public/worklet.js         AudioWorklet capture processor (served verbatim)
```

## Audio fidelity decisions (beyond the plan)

- **AGC / noise-suppression / echo-cancellation are forced OFF** in the
  `getUserMedia` constraints. Chrome enables `autoGainControl` by default, which
  would corrupt the §10 amplitude QC signals and cross-speaker level consistency.
- **48 kHz is verified, not assumed.** The setup screen reads back the hardware
  track rate and the `AudioContext` rate, stores both in metadata, and warns the
  participant if the hardware is below 44.1 kHz or is being resampled to 48 kHz.
- Every take is forced to **exactly 120 000 samples** (truncate/zero-pad) so
  duration is spec-exact regardless of UI jank.

## Durability

Each accepted recording is written to **IndexedDB before any network attempt**,
then uploaded to R2 with silent ×3 retries. Upload is two hops: the page POSTs
`{filePath, contentType}` to the Worker, gets a 5-minute presigned PUT URL, and
PUTs the blob straight to R2 — credentials never reach the browser. The recording
flow never blocks on or is interrupted by uploads. On reconnect and at session
end the queue is flushed. `beforeunload` warns only while uploads are pending or
the session is mid-task.

## Storage: Cloudflare R2 + Worker

The Worker lives in [upload-worker/](upload-worker/) and is configured
in [wrangler.toml](upload-worker/wrangler.toml).

```bash
cd upload-worker
npm install                    # @aws-sdk/client-s3 + s3-request-presigner
wrangler login                 # once, interactive
wrangler secret put R2_ACCOUNT_ID
wrangler secret put R2_ACCESS_KEY_ID
wrangler secret put R2_SECRET_ACCESS_KEY
wrangler deploy                # prints the worker URL
```

Then set `VITE_R2_WORKER_URL` in the webapp's `.env.local` to that URL and rebuild.
Objects land at `recordings/{PROLIFIC_PID}/{file}` in the `bleep-recordings`
bucket. R2 **CORS must allow** your study domain (and
`http://localhost:3000` / `:5000` for local testing) with method `PUT`, header
`Content-Type` .

## Setup

```bash
npm install
cp .env.example .env.local   # set VITE_R2_WORKER_URL + contact email
npm run dev                  # http://localhost:3000
```

getUserMedia needs a secure context — `localhost` qualifies; any real deployment
must be HTTPS.

### Required env (`.env.local`)

`VITE_R2_WORKER_URL` (the deployed Worker URL), plus `VITE_CONTACT_EMAIL`,
`VITE_PROLIFIC_COMPLETE_URL`, `VITE_PROLIFIC_NOCONSENT_URL`.

## Build & deploy

```bash
npm run build                # tsc --noEmit && vite build → dist/
firebase deploy --only hosting   # serves dist/ on your Firebase site
```

(Storage is R2, not Firebase — `firebase deploy` only handles hosting here.)

### ⚠ Before going live — lock down the Worker

The Worker endpoint is **unauthenticated**: anyone who finds the URL can request a
presigned PUT and upload junk (they cannot read or list the bucket). For a public
study this is usually acceptable and caught in QC, but if you want protection, add
an `X-API-Key` check  or Cloudflare Turnstile. R2 CORS +
the 5-minute URL expiry are the current safeguards.

## Testing locally without Prolific

Append a fake participant ID: `http://localhost:3000/?PROLIFIC_PID=TEST123`.
The trial order is seeded from this ID (reproducible per participant).
