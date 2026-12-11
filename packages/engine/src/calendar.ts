/**
 * Puzzle calendar. Dates are ISO strings (YYYY-MM-DD) for the calendar day in
 * Europe/London. A puzzle day is a weekday that isn't an England & Wales bank
 * holiday or in the Christmas break (25 Dec to 4 Jan). Puzzle #1 is launch day; numbers count puzzle days since then.
 */

export type IsoDate = string;

export const LAUNCH_DATE: IsoDate = '2026-12-14';

/** England & Wales bank holidays, from https://www.gov.uk/bank-holidays.json */
export const BANK_HOLIDAYS: ReadonlySet<IsoDate> = new Set([
  // 2026
  '2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-28',
  // 2027
  '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28',
  // 2028
  '2028-01-03', '2028-04-14', '2028-04-17', '2028-05-01', '2028-05-29', '2028-08-28', '2028-12-25', '2028-12-26',
  // 2029
  '2029-01-01', '2029-03-30', '2029-04-02', '2029-05-07', '2029-05-28', '2029-08-27', '2029-12-25', '2029-12-26',
]);

/** Last date the bank holiday list is known to be complete for. */
export const BANK_HOLIDAYS_COVER_UNTIL: IsoDate = '2029-12-31';

/** The game is off every year from 25 December to 4 January, inclusive. */
export const CHRISTMAS_BREAK = { from: '12-25', to: '01-04' } as const;

export function isChristmasBreak(date: IsoDate): boolean {
  const md = date.slice(5);
  return md >= CHRISTMAS_BREAK.from || md <= CHRISTMAS_BREAK.to;
}

const DAY_MS = 86_400_000;
const toUtc = (d: IsoDate) => Date.parse(`${d}T00:00:00Z`);
const fromUtc = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10);

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

const londonFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The calendar date in London at the given instant (handles GMT/BST). */
export function londonDate(instant: Date): IsoDate {
  return londonFormat.format(instant);
}

export function isPuzzleDay(date: IsoDate): boolean {
  if (date > BANK_HOLIDAYS_COVER_UNTIL) {
    throw new Error(`Bank holidays after ${BANK_HOLIDAYS_COVER_UNTIL} are not known; update calendar.ts`);
  }
  const weekday = new Date(toUtc(date)).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !BANK_HOLIDAYS.has(date) && !isChristmasBreak(date);
}

/** Puzzle number for a date, or null before launch or on a non-puzzle day. */
export function puzzleNumber(date: IsoDate): number | null {
  if (date < LAUNCH_DATE || !isPuzzleDay(date)) return null;
  let n = 0;
  for (let d = LAUNCH_DATE; d <= date; d = addDays(d, 1)) {
    if (isPuzzleDay(d)) n++;
  }
  return n;
}

/** Date of puzzle n (n >= 1). */
export function puzzleDate(n: number): IsoDate {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`Invalid puzzle number ${n}`);
  let d = addDays(LAUNCH_DATE, -1);
  for (let count = 0; count < n; ) {
    d = addDays(d, 1);
    if (isPuzzleDay(d)) count++;
  }
  return d;
}

/** The first puzzle day on or after the given date. */
export function nextPuzzleDay(date: IsoDate): IsoDate {
  let d = date < LAUNCH_DATE ? LAUNCH_DATE : date;
  while (!isPuzzleDay(d)) d = addDays(d, 1);
  return d;
}

export interface Today {
  date: IsoDate;
  /** Today's puzzle, or null on weekends, bank holidays, the Christmas break and before launch. */
  puzzleNumber: number | null;
  /** The latest puzzle on or before today (for streaks), or null before launch. */
  latestPuzzleNumber: number | null;
  /** When the next puzzle (after today's) becomes available. */
  nextPuzzleDate: IsoDate;
}

export function today(now: Date): Today {
  const date = londonDate(now);
  let latest: number | null = null;
  for (let d = date; d >= LAUNCH_DATE; d = addDays(d, -1)) {
    const n = puzzleNumber(d);
    if (n !== null) {
      latest = n;
      break;
    }
  }
  return {
    date,
    puzzleNumber: puzzleNumber(date),
    latestPuzzleNumber: latest,
    nextPuzzleDate: nextPuzzleDay(addDays(date, 1)),
  };
}
