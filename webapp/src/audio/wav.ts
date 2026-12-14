import { AUDIO } from '../config';

// Manual WAV encoding: Float32 [-1,1] → Int16 PCM → RIFF/WAVE container.
// 48 kHz, 16-bit, mono, exactly as the dataset spec requires (§6).

/** Concatenate captured render quanta into one Float32 buffer. */
export function mergeChunks(chunks: Float32Array[], totalLength: number): Float32Array {
  const out = new Float32Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * Force a buffer to exactly `targetSamples`: truncate if long, zero-pad if short.
 * Guarantees every recording is the spec duration (120000 samples @ 2.5 s).
 */
export function fitLength(samples: Float32Array, targetSamples: number): Float32Array {
  if (samples.length === targetSamples) return samples;
  const out = new Float32Array(targetSamples);
  out.set(samples.subarray(0, targetSamples));
  return out;
}

export function encodeWav(samples: Float32Array, sampleRate: number = AUDIO.SAMPLE_RATE): Blob {
  const numChannels = AUDIO.CHANNELS;
  const bytesPerSample = AUDIO.BIT_DEPTH / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * bytesPerSample;

  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // audio format = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, AUDIO.BIT_DEPTH, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  // Float32 → Int16, clamped.
  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    let s = Math.max(-1, Math.min(1, samples[i]));
    // Asymmetric scaling for full Int16 range without overflow at +1.0.
    s = s < 0 ? s * 0x8000 : s * 0x7fff;
    view.setInt16(offset, s, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
}
