// Password generation for the /password-generator page. Runs only in the browser: the
// password is made with crypto.getRandomValues and never sent anywhere unless the person
// chooses to turn it into a one-time link (which encrypts it first, like any other secret).

export const CHARSETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/~|',
} as const;

const LOOK_ALIKE = /[Il1O0o|]/g;

export type PasswordOptions = {
  length: number;
  lower: boolean;
  upper: boolean;
  digits: boolean;
  symbols: boolean;
  avoidLookAlike: boolean;
};

export const MIN_LENGTH = 8;
export const MAX_LENGTH = 128;

/** A uniform random integer in [0, max), with rejection sampling so there is no modulo bias. */
export function randomIndex(max: number): number {
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const buffer = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buffer);
    if (buffer[0] < limit) return buffer[0] % max;
  }
}

function chosenSets(options: PasswordOptions): string[] {
  const sets = (Object.keys(CHARSETS) as (keyof typeof CHARSETS)[])
    .filter((name) => options[name])
    .map((name) => (options.avoidLookAlike ? CHARSETS[name].replace(LOOK_ALIKE, '') : CHARSETS[name]));
  return sets.length ? sets : [CHARSETS.lower];
}

function clampLength(length: number) {
  return Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(length) || MIN_LENGTH));
}

export function generatePassword(options: PasswordOptions): string {
  const sets = chosenSets(options);
  const alphabet = sets.join('');
  const length = clampLength(options.length);
  // One character from each chosen set, so every box ticked is honoured; the rest from all.
  const chars = sets.map((set) => set[randomIndex(set.length)]);
  while (chars.length < length) chars.push(alphabet[randomIndex(alphabet.length)]);
  // Fisher–Yates shuffle, so the guaranteed characters are not always at the start.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/** Approximate entropy in bits, for the strength meter. */
export function strengthBits(options: PasswordOptions): number {
  return clampLength(options.length) * Math.log2(chosenSets(options).join('').length);
}
