import { AUDIO, QC } from '../config';
import type { QcMetrics } from '../state';

// Client-side QC signals (§10). Computed from the final Float32 take so the
// researcher can triage recordings without re-downloading audio. Never shown to
// the participant.

function toDb(linear: number): number {
  return linear <= 1e-9 ? -Infinity : 20 * Math.log10(linear);
}

/**
 * Peak, RMS, and speech-onset estimate.
 *
 * Onset = first point where short-window RMS energy crosses a small threshold,
 * measured in ms from the start of the take (i.e. from the spacebar press, since
 * capture begins immediately). Long onsets flag hesitation/confusion.
 */
export function analyse(samples: Float32Array): QcMetrics {
  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
    sumSq += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSq / Math.max(1, samples.length));
  const peakDb = toDb(peak);
  const rmsDb = toDb(rms);

  return {
    peak_db: round(peakDb),
    rms_db: round(rmsDb),
    onset_ms: estimateOnsetMs(samples),
    flag_quiet: peakDb < QC.PEAK_FLOOR_DB,
    flag_clipping: peakDb >= QC.CLIP_CEIL_DB,
  };
}

function estimateOnsetMs(samples: Float32Array): number | null {
  const win = Math.round(AUDIO.SAMPLE_RATE * 0.02); // 20 ms windows
  const threshold = 0.02; // linear RMS gate (~ -34 dB)
  for (let start = 0; start + win <= samples.length; start += win) {
    let sumSq = 0;
    for (let i = start; i < start + win; i++) sumSq += samples[i] * samples[i];
    const rms = Math.sqrt(sumSq / win);
    if (rms >= threshold) {
      return Math.round((start / AUDIO.SAMPLE_RATE) * 1000);
    }
  }
  return null;
}

function round(x: number): number {
  return Number.isFinite(x) ? Math.round(x * 10) / 10 : -99;
}
