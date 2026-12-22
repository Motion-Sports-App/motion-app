import { ALL_BOOKING_SLOTS } from '@/lib/constants';
import type { Venue } from '@/lib/data';

const pad = (n: number) => String(n).padStart(2, '0');

/** The date and minutes past midnight in Bangkok, wherever the visitor is. */
export function bangkokNow(now: Date = new Date()): { date: string; minutes: number } {
  // Thailand is UTC+7 all year.
  const local = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return {
    date: local.toISOString().slice(0, 10),
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

/** Move a "2026-12-21" date by a number of days. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** True once a slot such as "14:00 - 15:00" has started in Bangkok. */
export function hasSlotStarted(date: string, slot: string, now = bangkokNow()): boolean {
  if (date !== now.date) return date < now.date;
  return parseInt(slot, 10) * 60 <= now.minutes;
}

/** The hourly slots a venue is open for, from its operating hours. */
export function getVenueSlots(venue: Venue): string[] {
  const rawHours: any = venue.operating_hours;
  let open = (venue as any).open_time || '08:00';
  let close = (venue as any).close_time || '22:00';

  let hours = rawHours;
  if (typeof rawHours === 'string') {
    const trimmed = rawHours.trim();
    if (trimmed.startsWith('{')) {
      try {
        hours = JSON.parse(trimmed);
      } catch {
        hours = null; // ignore malformed JSON
      }
    } else {
      const times = trimmed.match(/\d{1,2}:\d{2}/g);
      hours = times && times.length >= 2 ? { open: times[0], close: times[1] } : null;
    }
  }
  if (hours && typeof hours === 'object') {
    open = hours.open_time || hours.open || hours.start || hours.openTime || open;
    close = hours.close_time || hours.close || hours.end || hours.closeTime || close;
  }

  const openHour = parseInt(String(open), 10);
  const closeHour = parseInt(String(close), 10);
  const from = isNaN(openHour) ? 8 : openHour;
  const to = isNaN(closeHour) ? 22 : closeHour === 0 ? 24 : closeHour;

  return ALL_BOOKING_SLOTS.filter((slot) => {
    const start = parseInt(slot, 10);
    return start >= from && start < to;
  });
}

/**
 * Describe chosen slots, joining only hours that follow each other:
 * "14:00 – 16:00 (2 hrs)" or "14:00 – 15:00, 20:00 – 21:00 (2 hrs)".
 */
export function formatSlots(slots: string[]): string {
  if (slots.length === 1) return slots[0];
  const runs: [number, number][] = [];
  [...slots].sort().forEach((slot) => {
    const start = parseInt(slot, 10);
    const last = runs[runs.length - 1];
    if (last && last[1] === start) last[1] = start + 1;
    else runs.push([start, start + 1]);
  });
  const label = runs
    .map(([from, to]) => `${pad(from)}:00 – ${pad(to % 24)}:00`)
    .join(', ');
  return `${label} (${slots.length} hrs)`;
}

/** Venues can offer several sports, stored as "Badminton, Tennis". */
export function venueHasSport(venue: Venue, sport: string): boolean {
  return String(venue.sport || '')
    .split(/[,/|]+/)
    .some((s) => s.trim().toLowerCase() === sport.toLowerCase());
}

/** Choices in the homepage time filter. `day` is days from today. */
export const TIME_WINDOWS = {
  any: null,
  'today-18': { day: 0, from: 18, to: 20 },
  'today-20': { day: 0, from: 20, to: 22 },
  'tomorrow-09': { day: 1, from: 9, to: 12 },
  'tomorrow-17': { day: 1, from: 17, to: 21 },
} as const;
export type TimeWindow = keyof typeof TIME_WINDOWS;

/** The slots inside a time filter that have not started yet. */
export function getWindowSlots(key: TimeWindow, now = bangkokNow()) {
  const window = TIME_WINDOWS[key];
  if (!window) return null;
  const date = addDays(now.date, window.day);
  const slots = ALL_BOOKING_SLOTS.filter((slot) => {
    const start = parseInt(slot, 10);
    return start >= window.from && start < window.to && !hasSlotStarted(date, slot, now);
  });
  return { date, slots };
}
