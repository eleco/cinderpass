import { describe, expect, it } from 'vitest';
import { CHARSETS, generatePassword, randomIndex, strengthBits, type PasswordOptions } from '@/lib/password';

const all: PasswordOptions = { length: 20, lower: true, upper: true, digits: true, symbols: true, avoidLookAlike: false };

describe('generatePassword', () => {
  it('returns the requested length', () => {
    for (const length of [8, 16, 64]) expect(generatePassword({ ...all, length })).toHaveLength(length);
  });

  it('includes at least one character from every chosen set', () => {
    for (let i = 0; i < 200; i++) {
      const password = generatePassword({ ...all, length: 8 });
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[0-9]/);
      expect([...password].some((c) => CHARSETS.symbols.includes(c))).toBe(true);
    }
  });

  it('uses only the chosen sets', () => {
    const password = generatePassword({ ...all, upper: false, symbols: false, length: 64 });
    expect(password).toMatch(/^[a-z0-9]+$/);
  });

  it('leaves out look-alike characters when asked', () => {
    for (let i = 0; i < 50; i++) {
      expect(generatePassword({ ...all, length: 64, avoidLookAlike: true })).not.toMatch(/[Il1O0o|]/);
    }
  });

  it('falls back to lowercase letters when every set is unticked', () => {
    expect(generatePassword({ ...all, lower: false, upper: false, digits: false, symbols: false })).toMatch(/^[a-z]{20}$/);
  });

  it('clamps the length to 8–128', () => {
    expect(generatePassword({ ...all, length: 2 })).toHaveLength(8);
    expect(generatePassword({ ...all, length: 1000 })).toHaveLength(128);
  });

  it('does not repeat', () => {
    expect(generatePassword(all)).not.toBe(generatePassword(all));
  });
});

describe('randomIndex', () => {
  it('is unbiased enough: every value of a non-power-of-two range turns up evenly', () => {
    const counts = new Array(7).fill(0);
    for (let i = 0; i < 70_000; i++) counts[randomIndex(7)]++;
    for (const count of counts) expect(Math.abs(count - 10_000)).toBeLessThan(600);
  });
});

describe('strengthBits', () => {
  it('is length × log2(alphabet size)', () => {
    expect(strengthBits({ ...all, upper: false, digits: false, symbols: false, length: 10 })).toBeCloseTo(10 * Math.log2(26));
  });
});
