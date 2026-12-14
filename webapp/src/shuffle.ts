import { WORDS, REGISTER_BLOCKS } from './words';
import type { WordItem, Register, RegisterBlock } from './words';
import { TRIAL } from './config';

// Deterministic, per-participant trial ordering. Seeding from PROLIFIC_PID means
// the same participant always gets the same order (reproducible for QC) while
// different participants get different orders (counterbalancing).

export interface TrialItem {
  /** 1-based position in the participant's session. */
  trialNumber: number;
  word: string;
  category: WordItem['category'];
  /** Delivery register logged with the take: neutral | expressive | ambient. */
  register: Register;
  /** Which recording pass this trial belongs to. Drives ordering, the mode chip,
   *  and the neutral→expressive handoff. Equals `register` except for silence
   *  (block neutral/expressive, register 'ambient'). */
  block: RegisterBlock;
  /** Which repetition of this word within its block, 1-based (1 take per block). */
  repetition: number;
  /** True for silence trials (participant stays quiet). */
  silence: boolean;
}

/** FNV-1a string hash → 32-bit seed. */
function hashSeed(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32 — small, fast, well-distributed seeded PRNG. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fisherYates<T>(arr: T[], rand: () => number): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** True if no word repeats within TRIAL.NO_REPEAT_WINDOW consecutive items. */
function satisfiesWindow(items: { word: string }[]): boolean {
  const w = TRIAL.NO_REPEAT_WINDOW;
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < Math.min(items.length, i + w); j++) {
      if (items[i].word === items[j].word) return false;
    }
  }
  return true;
}

interface PoolEntry {
  word: string;
  category: WordItem['category'];
  register: Register;
  block: RegisterBlock;
  silence: boolean;
}

/**
 * Build the ordered trial list for a participant (100 items in v1.2): two passes
 * over the full vocabulary — neutral block, then expressive block.
 *
 * Each block contains every word exactly once, shuffled independently. With one
 * occurrence per word per block, the no-repeat-window constraint is trivially met;
 * the reshuffle loop + greedy-repair fallback are retained for safety if the
 * vocabulary ever gains within-block repetitions.
 */
export function buildTrialOrder(prolificPid: string): TrialItem[] {
  const rand = mulberry32(hashSeed(prolificPid || 'fallback-seed'));
  const MAX_ATTEMPTS = 200;
  const trials: TrialItem[] = [];
  let trialNo = 0;

  for (const block of REGISTER_BLOCKS) {
    const pool: PoolEntry[] = WORDS.map((item) => ({
      word: item.word,
      category: item.category,
      block,
      register: item.silence ? 'ambient' : block,
      silence: !!item.silence,
    }));

    let ordered: PoolEntry[] | null = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const candidate = fisherYates(pool, rand);
      if (satisfiesWindow(candidate)) {
        ordered = candidate;
        break;
      }
    }
    if (!ordered) ordered = greedyRepair(pool, rand);

    // Per-word repetition index within this block (1 take per word per block).
    const repSeen = new Map<string, number>();
    for (const it of ordered) {
      const rep = (repSeen.get(it.word) ?? 0) + 1;
      repSeen.set(it.word, rep);
      trials.push({
        trialNumber: ++trialNo,
        word: it.word,
        category: it.category,
        register: it.register,
        block: it.block,
        repetition: rep,
        silence: it.silence,
      });
    }
  }

  return trials;
}

/**
 * Fallback: place items greedily, at each step picking (deterministically) a word
 * not present in the trailing window. Guarantees a valid order exists because no
 * word's count (3) exceeds the window size (5).
 */
function greedyRepair<T extends { word: string }>(pool: T[], rand: () => number): T[] {
  const w = TRIAL.NO_REPEAT_WINDOW;
  const remaining = fisherYates(pool, rand);
  const out: T[] = [];
  while (remaining.length) {
    const recent = new Set(out.slice(-(w - 1)).map((x) => x.word));
    let pick = remaining.findIndex((x) => !recent.has(x.word));
    if (pick === -1) pick = 0; // unreachable given counts < window, but stay total
    out.push(remaining.splice(pick, 1)[0]);
  }
  return out;
}
