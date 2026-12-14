import type { TrialItem } from './shuffle';
import type { WordCategory, Register } from './words';

// Single source of truth for the whole session. Screens read and mutate this;
// the final session_metadata.json is a projection of it (see screens/complete).

export type TrialStatus = 'recorded' | 'skipped' | 'pending';

/** Per-recording QC numbers (§10), logged not shown. */
export interface QcMetrics {
  peak_db: number;
  rms_db: number;
  /** ms from spacebar press to detected speech onset; null if no onset found. */
  onset_ms: number | null;
  flag_quiet: boolean;
  flag_clipping: boolean;
}

export interface TrialRecord {
  trial_number: number;
  word: string;
  word_category: WordCategory;
  /** Delivery register: neutral | expressive | ambient (silence). */
  register: Register;
  repetition: number;
  status: TrialStatus;
  retry_count: number;
  timestamp_start: string | null;
  timestamp_end: string | null;
  duration_ms: number | null;
  file_path: string | null;
  qc?: QcMetrics;
}

export interface Demographics {
  age_range: string;
  gender: string;
  // Where the speaker grew up (free text). Country comes from Prolific, not asked here.
  region: string;
  // Accent / dialect — optional, self-reported, multi-select (controlled vocab).
  // Deliberately kept SEPARATE from ethnicity/background so pronunciation is not
  // conflated with demographic identity (see bleep_accent_demographic_metadata).
  // Accent / dialect — REQUIRED, multi-select (controlled vocab). Kept SEPARATE
  // from ethnicity so pronunciation is not conflated with demographic identity.
  accent_dialect: string[];
  accent_dialect_other: string;
  // The optional fields below are single-select to keep the form compact.
  background: string; // ethnicity, aggregate-only; '' if unanswered
  languages_spoken_comfortably: string; // english_only | english_plus | prefer_not_to_say
  languages_other: string;
  media_exposure: string;
  english_acquisition_age: string; // controlled band; e.g. from_birth, age_5_10, …
  years_in_current_region: string; // controlled band; e.g. 1_5, 11_20, …
}

export interface DeviceInfo {
  browser: string;
  os: string;
  audio_input_device: string;
  /** Rate actually delivered by the hardware track. */
  hardware_sample_rate: number | null;
  /** Rate the AudioContext is running at (may differ if resampled). */
  context_sample_rate: number | null;
}

/** Time spent on each screen, in navigation order (per-page time analysis). */
export interface ScreenTiming {
  screen: string;
  enter: string; // ISO timestamp on entry
  exit: string | null; // ISO timestamp on leaving (null while active / for the last)
  duration_ms: number | null;
}

export interface SessionState {
  prolificPid: string;
  studyId: string | null;
  sessionId: string | null;

  consentTimestamp: string | null;
  /** Version of the participation agreement the participant accepted (§ evidence
   *  log) — proves which terms the rights grant was made against. */
  agreementVersion: string | null;
  /** Document-level label of the agreement accepted, logged verbatim. */
  agreementStatement: string | null;
  /** Per-item consent responses accepted (verbatim statement texts), v3.0. */
  consentItems: string[] | null;
  /** Optional voice-cloning consent (CONSENT_ITEMS item 8); null until consent. */
  voiceCloneConsent: boolean | null;
  /** Client IP at the moment of consent, as seen server-side. Best-effort: null
   *  if the lookup failed or the worker is unconfigured. */
  consentIp: string | null;
  sessionStart: string | null;
  sessionEnd: string | null;

  device: DeviceInfo;
  demographics: Demographics | null;

  trialOrder: TrialItem[];
  /** Parallel to trialOrder, one record per trial, mutated as the session runs. */
  trials: TrialRecord[];
  /** Index into trialOrder of the trial currently being presented. */
  currentIndex: number;

  /** Tab focus/blur events during the recording block (§10). */
  focusEvents: { type: 'blur' | 'focus'; t: string }[];
  /** Per-screen timing in navigation order (per-page time-taken analysis). */
  screenTimings: ScreenTiming[];
}

export function createSessionState(
  prolificPid: string,
  studyId: string | null,
  sessionId: string | null,
  trialOrder: TrialItem[]
): SessionState {
  return {
    prolificPid,
    studyId,
    sessionId,
    consentTimestamp: null,
    agreementVersion: null,
    agreementStatement: null,
    consentItems: null,
    voiceCloneConsent: null,
    consentIp: null,
    sessionStart: null,
    sessionEnd: null,
    device: {
      browser: '',
      os: '',
      audio_input_device: '',
      hardware_sample_rate: null,
      context_sample_rate: null,
    },
    demographics: null,
    trialOrder,
    trials: trialOrder.map((t) => ({
      trial_number: t.trialNumber,
      word: t.word,
      word_category: t.category,
      register: t.register,
      repetition: t.repetition,
      status: 'pending',
      retry_count: 0,
      timestamp_start: null,
      timestamp_end: null,
      duration_ms: null,
      file_path: null,
    })),
    currentIndex: 0,
    focusEvents: [],
    screenTimings: [],
  };
}
