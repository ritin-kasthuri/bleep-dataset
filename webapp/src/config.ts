// Central tuning constants and environment access. One place to change timings,
// audio spec, and QC thresholds.

import { REGISTER_BLOCKS, REGISTER_BLOCK_SIZE } from './words';

export const AUDIO = {
  /** Target capture rate. Verified against hardware at setup, not assumed. */
  SAMPLE_RATE: 48000,
  CHANNELS: 1,
  BIT_DEPTH: 16,
  /** Silent pre-roll captured before the "Speak now" cue. The SPACEBAR press/
   *  release clicks land here so they can be trimmed offline (see lead_in_ms in
   *  session_metadata), and it doubles as a clean per-clip noise-floor sample. */
  LEAD_IN_MS: 500,
  /** Window the participant is given to say the word ("Speak now" + countdown).
   *  Sized from data: p99 word length ≈ 1.18 s, max 1.34 s, so 2 s is ample. */
  SPEAK_MS: 2000,
  /** Total captured length per take = LEAD_IN_MS + SPEAK_MS. 2.5 s @ 48 kHz =
   *  120000 samples — file length is unchanged; the old trailing dead air has
   *  simply moved to the front as the lead-in. */
  RECORD_MS: 2500,
  /** Mic-test capture length (§3, Screen 3). */
  TEST_RECORD_MS: 4000,
  /** Below this hardware rate we warn but still allow continuation (§3). */
  MIN_ACCEPTABLE_RATE: 44100,
} as const;

export const RECORD_SAMPLES = Math.round((AUDIO.SAMPLE_RATE * AUDIO.RECORD_MS) / 1000);
/** Front pre-roll length in samples. Excluded from QC so the keypress click can
 *  never become the clip's peak / trigger clipping; the pre-roll still stays in
 *  the saved WAV (trimmed downstream, not here). */
export const LEAD_IN_SAMPLES = Math.round((AUDIO.SAMPLE_RATE * AUDIO.LEAD_IN_MS) / 1000);

export const TIMING = {
  /** Neutral inter-trial gap before the next word appears (§6a). */
  TRANSITION_MS: 500,
} as const;

export const TRIAL = {
  MAX_RETRIES: 3,
  /** No word repeats within this many consecutive trials (§6f). */
  NO_REPEAT_WINDOW: 5,
  /** Trials into each register block before its single mid-block pause. */
  CHUNK_A: 25,
} as const;

/** Trial counts (1-based, completed) after which a mid-block break fires — one
 *  per register block, CHUNK_A trials in. e.g. blocks of 50 → breaks at 25 and 75.
 *  The neutral→expressive boundary is deliberately NOT here: it routes to the
 *  expressive instruction screen instead (see screens/recording → onRegisterChange). */
export const BREAK_AFTER: readonly number[] = REGISTER_BLOCKS.map(
  (_, i) => i * REGISTER_BLOCK_SIZE + TRIAL.CHUNK_A
);

/** Per-recording QC flags (§10), computed client-side, logged not shown. */
export const QC = {
  PEAK_FLOOR_DB: -40, // below this = too quiet
  CLIP_CEIL_DB: -0.1, // at/above this = clipping
} as const;

export const ENV = {
  contactEmail: import.meta.env.VITE_CONTACT_EMAIL ?? 'the research team',
  prolificCompleteUrl:
    import.meta.env.VITE_PROLIFIC_COMPLETE_URL ??
    'https://app.prolific.com/submissions/complete',
  prolificNoConsentUrl:
    import.meta.env.VITE_PROLIFIC_NOCONSENT_URL ??
    'https://app.prolific.com/submissions/complete',
  // Screen-out redirect for genuinely incompatible setups (mobile, unsupported
  // audio). MUST carry the study's *screen-out* completion code (cc=…), which is
  // distinct from the main completion code — otherwise Prolific records these as
  // full completions instead of routing them to your screen-out handling.
  prolificScreenoutUrl:
    import.meta.env.VITE_PROLIFIC_SCREENOUT_URL ??
    'https://app.prolific.com/submissions/complete',
  // The fixed completion code Prolific assigns to THIS study (Study setup →
  // "Completion code"). It is the same for every participant — Prolific verifies
  // the code, not a per-participant value. Set via env; placeholder warns if unset.
  prolificCompletionCode:
    import.meta.env.VITE_PROLIFIC_COMPLETION_CODE ?? 'SET-COMPLETION-CODE',
} as const;
