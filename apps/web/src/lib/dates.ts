import { addDays, londonDate } from '@qualco-wordle/engine';

const longFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** "Monday 4 January" */
export const longDate = (iso: string) => longFormat.format(new Date(`${iso}T12:00:00Z`)).replace(',', '');

/** The instant London's calendar reaches the given date (handles GMT/BST). */
export function londonMidnight(iso: string): Date {
  for (const hour of [0, -1]) {
    const t = new Date(Date.parse(`${iso}T00:00:00Z`) + hour * 3_600_000);
    if (londonDate(t) === iso && londonDate(new Date(t.getTime() - 1)) !== iso) return t;
  }
  return new Date(`${iso}T00:00:00Z`);
}

/** "today", "tomorrow" or "Monday 4 January" relative to a London date. */
export function relativeDay(iso: string, today: string) {
  if (iso === today) return 'today';
  if (iso === addDays(today, 1)) return 'tomorrow';
  return `on ${longDate(iso)}`;
}

export function countdown(ms: number) {
  const mins = Math.max(0, Math.ceil(ms / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}
