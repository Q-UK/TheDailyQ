import { describe, expect, it } from 'vitest';
import {
  BANK_HOLIDAYS_COVER_UNTIL,
  LAUNCH_DATE,
  isChristmasBreak,
  isPuzzleDay,
  londonDate,
  nextPuzzleDay,
  puzzleDate,
  puzzleNumber,
  today,
} from './calendar';

describe('puzzle calendar', () => {
  it('launch day is Monday 14 Dec 2026 and puzzle #1', () => {
    expect(LAUNCH_DATE).toBe('2026-12-14');
    expect(puzzleNumber('2026-12-14')).toBe(1);
  });

  it('has no puzzle before launch, at weekends or on bank holidays', () => {
    expect(puzzleNumber('2026-12-11')).toBeNull(); // Friday before launch
    expect(puzzleNumber('2026-12-19')).toBeNull(); // Saturday
    expect(puzzleNumber('2026-12-20')).toBeNull(); // Sunday
    expect(puzzleNumber('2026-12-25')).toBeNull(); // Christmas Day
    expect(puzzleNumber('2026-12-28')).toBeNull(); // Boxing Day (substitute)
    expect(puzzleNumber('2027-01-01')).toBeNull(); // New Year's Day
  });

  it('numbers the first weeks correctly across Christmas', () => {
    const expected: Record<string, number> = {
      '2026-12-14': 1, '2026-12-15': 2, '2026-12-16': 3, '2026-12-17': 4, '2026-12-18': 5,
      '2026-12-21': 6, '2026-12-22': 7, '2026-12-23': 8, '2026-12-24': 9,
      '2027-01-05': 10, '2027-01-06': 11,
    };
    for (const [date, n] of Object.entries(expected)) {
      expect(puzzleNumber(date), date).toBe(n);
      expect(puzzleDate(n), String(n)).toBe(date);
    }
  });

  it('puzzleDate and puzzleNumber are inverses for the first 500 puzzles', () => {
    for (let n = 1; n <= 500; n++) expect(puzzleNumber(puzzleDate(n))).toBe(n);
  });

  it('finds the next puzzle day', () => {
    expect(nextPuzzleDay('2026-12-01')).toBe('2026-12-14');
    expect(nextPuzzleDay('2026-12-24')).toBe('2026-12-24');
    expect(nextPuzzleDay('2026-12-25')).toBe('2027-01-05');
  });

  it('is off for the Christmas break, 25 Dec to 4 Jan, every year', () => {
    for (const d of ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-04', '2027-12-29', '2028-01-04']) {
      expect(isChristmasBreak(d), d).toBe(true);
      expect(isPuzzleDay(d), d).toBe(false);
    }
    for (const d of ['2026-12-24', '2027-01-05', '2027-12-24', '2028-01-05']) expect(isChristmasBreak(d), d).toBe(false);
    expect(isPuzzleDay('2027-12-23')).toBe(true);
  });

  it('refuses dates past the known bank holidays', () => {
    expect(() => isPuzzleDay('2030-01-02')).toThrow(/update calendar/);
  });

  it('bank holiday list has at least a year left (update from gov.uk if this fails)', () => {
    const inOneYear = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
    expect(BANK_HOLIDAYS_COVER_UNTIL >= inOneYear).toBe(true);
  });
});

describe('London time', () => {
  it('rolls over at midnight London time in winter (GMT)', () => {
    expect(londonDate(new Date('2026-12-14T23:59:59Z'))).toBe('2026-12-14');
    expect(londonDate(new Date('2026-12-15T00:00:00Z'))).toBe('2026-12-15');
  });

  it('rolls over at midnight London time in summer (BST = UTC+1)', () => {
    expect(londonDate(new Date('2027-06-14T22:59:59Z'))).toBe('2027-06-14');
    expect(londonDate(new Date('2027-06-14T23:00:00Z'))).toBe('2027-06-15');
  });
});

describe('today', () => {
  it('on a puzzle day', () => {
    expect(today(new Date('2026-12-16T09:00:00Z'))).toEqual({
      date: '2026-12-16',
      puzzleNumber: 3,
      latestPuzzleNumber: 3,
      nextPuzzleDate: '2026-12-17',
    });
  });

  it('in the Christmas break there is no puzzle; the latest was Christmas Eve', () => {
    for (const d of ['2026-12-25', '2026-12-30', '2027-01-04']) {
      expect(today(new Date(`${d}T12:00:00Z`))).toEqual({
        date: d,
        puzzleNumber: null,
        latestPuzzleNumber: 9,
        nextPuzzleDate: '2027-01-05',
      });
    }
  });

  it('before launch', () => {
    expect(today(new Date('2026-12-03T12:00:00Z'))).toMatchObject({
      puzzleNumber: null,
      latestPuzzleNumber: null,
      nextPuzzleDate: '2026-12-14',
    });
  });
});
