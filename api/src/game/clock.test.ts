import { describe, expect, it } from 'vitest';
import { makeClock } from './clock';

const real = () => new Date('2026-12-03T10:00:00Z');

describe('makeClock', () => {
  it('uses the real time by default', () => {
    const c = makeClock({}, real);
    expect(c.now()).toEqual(real());
    expect(c.description).toBeUndefined();
  });

  it('freezes time with TEST_NOW', () => {
    const c = makeClock({ TEST_NOW: '2026-12-14T09:00:00Z' }, real);
    expect(c.now().toISOString()).toBe('2026-12-14T09:00:00.000Z');
    expect(c.description).toMatch(/frozen/);
  });

  it("jumps to launch day with TEST_DAY_OFFSET=auto", () => {
    const c = makeClock({ TEST_DAY_OFFSET: 'auto' }, real);
    expect(c.now().toISOString().slice(0, 10)).toBe('2026-12-14');
  });

  it('does nothing with auto after launch', () => {
    const after = () => new Date('2027-01-05T10:00:00Z');
    expect(makeClock({ TEST_DAY_OFFSET: 'auto' }, after).now()).toEqual(after());
  });

  it('refuses to run against the production database', () => {
    expect(() =>
      makeClock({ TEST_NOW: '2026-12-14T09:00:00Z', DATABASE_URL: 'sqlserver://x:1433;database=wordle-prod;' }, real),
    ).toThrow(/production/);
  });

  it('rejects bad values', () => {
    expect(() => makeClock({ TEST_NOW: 'soon' }, real)).toThrow();
    expect(() => makeClock({ TEST_DAY_OFFSET: 'lots' }, real)).toThrow();
  });
});
