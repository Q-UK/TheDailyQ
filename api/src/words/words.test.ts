import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALLOWED_GUESSES } from './allowed';
import { ANSWERS } from './answers';

const allowed = new Set(ALLOWED_GUESSES);

describe('word lists', () => {
  it('are lowercase five-letter words with no duplicates', () => {
    for (const list of [ANSWERS, ALLOWED_GUESSES]) {
      expect(list.every((w) => /^[a-z]{5}$/.test(w))).toBe(true);
      expect(new Set(list).size).toBe(list.length);
    }
  });

  it('has enough answers for years of weekday puzzles', () => {
    expect(ANSWERS.length).toBeGreaterThan(1500);
    expect(ALLOWED_GUESSES.length).toBeGreaterThan(10_000);
  });

  it('accepts every answer as a guess', () => {
    expect(ANSWERS.filter((w) => !allowed.has(w))).toEqual([]);
  });

  it('uses British spellings', () => {
    for (const w of ['metre', 'fibre', 'litre', 'sabre', 'mould', 'kerbs', 'tyres', 'ochre', 'aeons']) {
      expect(allowed.has(w), w).toBe(true);
    }
    for (const w of ['color', 'fiber', 'saber', 'liter', 'molds', 'humor', 'favor', 'odors']) {
      expect(allowed.has(w), w).toBe(false);
    }
  });

  it('keeps plurals and past tenses out of the answers', () => {
    for (const w of ['books', 'games', 'baked', 'added']) {
      expect(allowed.has(w), w).toBe(true);
      expect(ANSWERS.includes(w), w).toBe(false);
    }
  });

  it('keeps excluded words out of the answers', () => {
    for (const w of ['gonna', 'bogan', 'karat']) expect(ANSWERS.includes(w), w).toBe(false);
  });

  // Blocked words are stored hashed (scripts/wordlists/blocked-*.sha256).
  const hashes = (file: string) =>
    new Set(
      readFileSync(new URL(`../../../scripts/wordlists/${file}`, import.meta.url), 'utf8')
        .split('\n')
        .filter((l) => l.trim() && !l.startsWith('#')),
    );
  const sha256 = (w: string) => createHash('sha256').update(w).digest('hex');

  it('never uses a blocked word as an answer', () => {
    const blocked = new Set([...hashes('blocked-answers.sha256'), ...hashes('blocked-all.sha256')]);
    expect(blocked.size).toBeGreaterThan(30);
    expect(ANSWERS.filter((w) => blocked.has(sha256(w)))).toEqual([]);
  });

  it('never accepts a slur as a guess', () => {
    const blocked = hashes('blocked-all.sha256');
    expect(ALLOWED_GUESSES.filter((w) => blocked.has(sha256(w)))).toEqual([]);
  });
});
