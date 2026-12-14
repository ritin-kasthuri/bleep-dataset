import { AUDIO, RECORD_SAMPLES, LEAD_IN_SAMPLES } from '../config';
import { mergeChunks, fitLength, encodeWav } from './wav';
import { analyse } from './qc';
import type { QcMetrics } from '../state';

// The audio engine. Deliberately a plain class with no framework binding: the
// capture path is the one part of the app that must never be perturbed by UI
// rendering. UI code only ever calls these methods and reads getLevel().

export interface RecorderInfo {
  deviceLabel: string;
  /** Rate the hardware track reports delivering. */
  hardwareSampleRate: number | null;
  /** Rate the AudioContext runs at (target 48 kHz; may be resampled). */
  contextSampleRate: number;
  /** True if hardware is at/above MIN_ACCEPTABLE_RATE. */
  acceptable: boolean;
  /** True if we genuinely have native 48 kHz, not an upsample. */
  trueTargetRate: boolean;
}

export interface Take {
  samples: Float32Array;
  blob: Blob;
  durationMs: number;
  qc: QcMetrics;
}

export class Recorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private worklet: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;

  private capturing = false;
  private chunks: Float32Array[] = [];
  private capturedSamples = 0;
  private targetSamples = 0;
  private resolveTake: ((t: Take) => void) | null = null;
  private stopTimer: number | null = null;

  /** Negotiate the mic and build the audio graph. Call after a user gesture. */
  async init(): Promise<RecorderInfo> {
    // Force off all browser DSP — AGC in particular would corrupt the amplitude
    // QC signals and amplitude consistency across the dataset.
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: AUDIO.CHANNELS,
        sampleRate: AUDIO.SAMPLE_RATE,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    });

    this.ctx = new AudioContext({ sampleRate: AUDIO.SAMPLE_RATE });
    if (this.ctx.state === 'suspended') await this.ctx.resume();

    await this.ctx.audioWorklet.addModule('/worklet.js');

    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.worklet = new AudioWorkletNode(this.ctx, 'bleep-capture', {
      numberOfInputs: 1,
      numberOfOutputs: 0,
      channelCount: AUDIO.CHANNELS,
    });
    this.worklet.port.onmessage = (e) => this.onFrame(e.data as Float32Array);

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;

    // source feeds both the analyser (meter) and the capture worklet.
    this.source.connect(this.analyser);
    this.source.connect(this.worklet);

    return this.describe();
  }

  private describe(): RecorderInfo {
    const track = this.stream?.getAudioTracks()[0];
    const settings = track?.getSettings();
    const hardwareSampleRate = settings?.sampleRate ?? null;
    const contextSampleRate = this.ctx?.sampleRate ?? 0;
    const hwRate = hardwareSampleRate ?? contextSampleRate;
    return {
      deviceLabel: track?.label || 'Unknown microphone',
      hardwareSampleRate,
      contextSampleRate,
      acceptable: hwRate >= AUDIO.MIN_ACCEPTABLE_RATE,
      // If the hardware reports a rate and it isn't 48 k, the 48 k context is a
      // resample, not native capture — flag it for the participant and metadata.
      trueTargetRate:
        hardwareSampleRate === null
          ? contextSampleRate === AUDIO.SAMPLE_RATE
          : hardwareSampleRate === AUDIO.SAMPLE_RATE,
    };
  }

  /** Resume the AudioContext. Call from within a user-gesture handler. */
  async resume(): Promise<void> {
    if (this.ctx && this.ctx.state === 'suspended') await this.ctx.resume();
  }

  /** 0..1 instantaneous level for the meter. Cheap; safe to poll every frame. */
  getLevel(): number {
    if (!this.analyser) return 0;
    const buf = new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(buf);
    let peak = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = Math.abs(buf[i] - 128) / 128;
      if (v > peak) peak = v;
    }
    return peak;
  }

  /**
   * `bars` normalised (0..1) spectrum magnitudes for a live visualiser. Uses the
   * lower ~half of the frequency bins (where speech energy sits) bucketed into
   * `bars` groups. Cheap; safe to poll every animation frame.
   */
  getSpectrum(bars: number): number[] {
    const out = new Array(bars).fill(0);
    if (!this.analyser) return out;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    const usable = Math.floor(data.length * 0.5); // speech-relevant low half
    const per = Math.max(1, Math.floor(usable / bars));
    for (let b = 0; b < bars; b++) {
      let sum = 0;
      for (let i = 0; i < per; i++) sum += data[b * per + i] ?? 0;
      out[b] = sum / per / 255;
    }
    return out;
  }

  /**
   * Record exactly `ms` of audio (default the spec 2.5 s). Resolves with a take
   * whose sample count is forced to the exact target length.
   */
  record(ms: number = AUDIO.RECORD_MS): Promise<Take> {
    if (!this.ctx) throw new Error('Recorder not initialised');
    const target =
      ms === AUDIO.RECORD_MS
        ? RECORD_SAMPLES
        : Math.round((this.ctx.sampleRate * ms) / 1000);

    this.chunks = [];
    this.capturedSamples = 0;
    this.targetSamples = target;
    this.capturing = true;
    this.worklet?.port.postMessage('start');

    // Backstop timer: even if frames stall, finish on schedule.
    this.stopTimer = window.setTimeout(() => this.finish(ms), ms + 120);

    return new Promise<Take>((resolve) => {
      this.resolveTake = resolve;
    });
  }

  private onFrame(frame: Float32Array): void {
    if (!this.capturing) return;
    this.chunks.push(frame);
    this.capturedSamples += frame.length;
    if (this.capturedSamples >= this.targetSamples) this.finish(AUDIO.RECORD_MS);
  }

  private finish(ms: number): void {
    if (!this.capturing) return;
    this.capturing = false;
    this.worklet?.port.postMessage('stop');
    if (this.stopTimer !== null) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    const merged = mergeChunks(this.chunks, this.capturedSamples);
    const fitted = fitLength(merged, this.targetSamples);
    const sr = this.ctx?.sampleRate ?? AUDIO.SAMPLE_RATE;
    const take: Take = {
      samples: fitted,
      blob: encodeWav(fitted, sr),
      durationMs: ms,
      // QC the speech window only — exclude the lead-in so the SPACEBAR click is
      // never mistaken for the peak (and never trips clip detection). The lead-in
      // remains in `samples`/`blob`; it's trimmed downstream, not dropped here.
      // Gate on capture length so the mic test (a different length) is unaffected.
      qc: analyse(
        this.targetSamples === RECORD_SAMPLES ? fitted.subarray(LEAD_IN_SAMPLES) : fitted
      ),
    };
    this.chunks = [];
    this.resolveTake?.(take);
    this.resolveTake = null;
  }

  /** Whether a capture is currently in progress. */
  get isRecording(): boolean {
    return this.capturing;
  }

  async close(): Promise<void> {
    this.worklet?.port.postMessage('stop');
    this.stream?.getTracks().forEach((t) => t.stop());
    this.source?.disconnect();
    this.worklet?.disconnect();
    this.analyser?.disconnect();
    if (this.ctx && this.ctx.state !== 'closed') await this.ctx.close();
    this.ctx = null;
  }
}
