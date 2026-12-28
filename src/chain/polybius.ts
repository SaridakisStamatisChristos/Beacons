/**
 * The torch code Polybius describes (Histories 10.45): the alphabet cut into
 * five tablets. Torches raised on the left give the tablet, those on the right
 * the letter on it.
 */
export const TABLETS = ['ΑΒΓΔΕ', 'ΖΗΘΙΚ', 'ΛΜΝΞΟ', 'ΠΡΣΤΥ', 'ΦΧΨΩ'] as const;

const TWO: Record<string, string> = { TH: 'Θ', PH: 'Φ', CH: 'Χ', KH: 'Χ', PS: 'Ψ', KS: 'Ξ', OU: 'ΟΥ' };
const ONE: Record<string, string> = {
  A: 'Α', B: 'Β', C: 'Κ', D: 'Δ', E: 'Ε', F: 'Φ', G: 'Γ', H: '', I: 'Ι', J: 'Ι', K: 'Κ', L: 'Λ', M: 'Μ', N: 'Ν', O: 'Ο',
  P: 'Π', Q: 'Κ', R: 'Ρ', S: 'Σ', T: 'Τ', U: 'Υ', V: 'Β', W: 'ΟΥ', X: 'Ξ', Y: 'Υ', Z: 'Ζ',
};

/** Any text to the 24 letters: Greek loses its accents, Latin is spelled out in Greek. */
export function toGreek(text: string): string {
  const plain = text.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/Ϲ/g, 'Σ');
  let out = '';
  for (let i = 0; i < plain.length; i++) {
    const two = TWO[plain.slice(i, i + 2)];
    const ch = plain[i] as string;
    if (two) {
      out += two;
      i += 1;
    } else if (TABLETS.some((t) => t.includes(ch))) out += ch;
    else out += ONE[ch] ?? '';
  }
  return out;
}

export interface Signal {
  readonly letter: string;
  readonly left: number;
  readonly right: number;
}

export const encode = (text: string): Signal[] =>
  [...toGreek(text)].map((letter) => {
    const left = TABLETS.findIndex((t) => t.includes(letter));
    return { letter, left: left + 1, right: (TABLETS[left] as string).indexOf(letter) + 1 };
  });

export const decode = (signals: readonly Signal[]): string => signals.map((s) => TABLETS[s.left - 1]?.[s.right - 1] ?? '').join('');

/** Two lights this far apart are just two lights to a good eye at night: three minutes of arc. A judgement. */
const SPLIT = (3 / 60) * (Math.PI / 180);
export const spacing = (metres: number): number => metres * SPLIT;

/** Minutes to raise, read and lower one letter. A judgement. */
export const PER_LETTER = 1;
/** Every station passes a letter on while the next one is coming, so a longer chain adds little. */
export const minutesToSend = (letters: number, legs: number): number => (letters ? (letters + legs - 1) * PER_LETTER : 0);
