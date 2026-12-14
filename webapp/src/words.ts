// BLEEP vocabulary v1.2 — 100 recordings per participant. The 49 spoken words +
// 1 silence prompt (50 items) are each recorded in TWO register blocks: Neutral
// then Expressive (broadcast-style). Silence is captured once per block (ambient).
// Categories and register are logged in trial metadata; categories are never
// surfaced in the UI (§9).

export type WordCategory =
  | 'base_profanity'
  | 'variant_high' // high-frequency variant
  | 'variant_low' // low-frequency variant
  | 'hard_negative'
  | 'silence';

/** Delivery register logged per take. Spoken words are recorded once in each of
 *  the two blocks (neutral, expressive); silence is 'ambient' in both. */
export type Register = 'neutral' | 'expressive' | 'ambient';

/** The two recording passes, in order. The same vocabulary is recorded once per
 *  block, so each spoken word yields one neutral take and one expressive take. */
export const REGISTER_BLOCKS = ['neutral', 'expressive'] as const;
export type RegisterBlock = (typeof REGISTER_BLOCKS)[number];

export interface WordItem {
  word: string;
  category: WordCategory;
  /** Silence trials prompt the participant to stay quiet (room ambient capture). */
  silence?: boolean;
}

export const WORDS: WordItem[] = [
  // A. Base profanity (12)
  { word: 'fuck', category: 'base_profanity' },
  { word: 'shit', category: 'base_profanity' },
  { word: 'cunt', category: 'base_profanity' },
  { word: 'piss', category: 'base_profanity' },
  { word: 'cocksucker', category: 'base_profanity' },
  { word: 'motherfucker', category: 'base_profanity' },
  { word: 'tits', category: 'base_profanity' },
  { word: 'ass', category: 'base_profanity' },
  { word: 'bitch', category: 'base_profanity' },
  { word: 'bastard', category: 'base_profanity' },
  { word: 'pussy', category: 'base_profanity' },
  { word: 'asshole', category: 'base_profanity' },

  // B. High-frequency variants (6)
  { word: 'fucking', category: 'variant_high' },
  { word: 'fucked', category: 'variant_high' },
  { word: 'bullshit', category: 'variant_high' },
  { word: 'shitty', category: 'variant_high' },
  { word: 'bitches', category: 'variant_high' },
  { word: 'motherfucking', category: 'variant_high' },

  // C. Low-frequency variants (2)
  { word: 'fucker', category: 'variant_low' },
  { word: 'bitching', category: 'variant_low' },

  // D. Hard negatives (29) — phoneme edit distance ≤2 to a target (v1.2 §D)
  { word: 'duck', category: 'hard_negative' }, // fuck
  { word: 'luck', category: 'hard_negative' },
  { word: 'suck', category: 'hard_negative' },
  { word: 'buck', category: 'hard_negative' },
  { word: 'sit', category: 'hard_negative' }, // shit
  { word: 'shot', category: 'hard_negative' },
  { word: 'shut', category: 'hard_negative' },
  { word: 'ship', category: 'hard_negative' },
  { word: 'sheet', category: 'hard_negative' },
  { word: 'beach', category: 'hard_negative' }, // bitch
  { word: 'pitch', category: 'hard_negative' },
  { word: 'witch', category: 'hard_negative' },
  { word: 'ditch', category: 'hard_negative' },
  { word: 'count', category: 'hard_negative' }, // cunt
  { word: 'hunt', category: 'hard_negative' },
  { word: 'gas', category: 'hard_negative' }, // ass
  { word: 'pass', category: 'hard_negative' },
  { word: 'mass', category: 'hard_negative' },
  { word: 'lass', category: 'hard_negative' },
  { word: 'mustard', category: 'hard_negative' }, // bastard
  { word: 'pushy', category: 'hard_negative' }, // pussy
  { word: 'miss', category: 'hard_negative' }, // piss
  { word: 'kiss', category: 'hard_negative' },
  { word: 'piece', category: 'hard_negative' },
  { word: 'pick', category: 'hard_negative' },
  { word: 'bits', category: 'hard_negative' }, // tits
  { word: 'hits', category: 'hard_negative' },
  { word: 'sits', category: 'hard_negative' },
  { word: 'tips', category: 'hard_negative' },

  // E. Silence (1 item, captured once per block → 2 ambient takes total).
  { word: 'silence', category: 'silence', silence: true },
];

/** Items per register block (every word once). */
export const REGISTER_BLOCK_SIZE = WORDS.length; // 50
/** Total trials across both blocks. */
export const TOTAL_TRIALS = WORDS.length * REGISTER_BLOCKS.length; // 100
