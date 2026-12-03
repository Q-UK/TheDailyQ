import type { Colour } from '@qualco-wordle/engine';

const TO_CHAR: Record<Colour, string> = { correct: 'c', present: 'p', absent: 'a' };
const FROM_CHAR: Record<string, Colour> = { c: 'correct', p: 'present', a: 'absent' };

export const encodeColours = (colours: Colour[]) => colours.map((c) => TO_CHAR[c]).join('');
export const decodeColours = (s: string) => [...s].map((ch) => FROM_CHAR[ch]!);
