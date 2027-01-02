import { translate, type Language } from '@/lib/i18n';

// Each hour of a checkout is saved as its own booking, labelled like
// "14:00 - 15:00 · Courts 1, 2". These helpers put the checkout back together.

const pad = (n: number) => String(n).padStart(2, '0');

export function extractExplicitCourts(slot: string): number[] {
  const match = slot.match(/Courts?\s*([\d,\s]+)/i);
  if (!match) return [];
  return match[1]
    .split(',')
    .map((n) => parseInt(n.trim(), 10))
    .filter((n) => !isNaN(n) && n > 0);
}

/** The courts in a booking. Older ones have no court numbers, so they count from 1. */
export function getCourts(slot: string, courtCount?: number | null): number[] {
  const explicit = extractExplicitCourts(slot);
  if (explicit.length > 0) return explicit;
  return Array.from({ length: Math.max(1, Number(courtCount || 1)) }, (_, i) => i + 1);
}

/** How many courts to cancel in one booking, and how many it had when that was chosen. */
export type CancelItem = { code: string; count: number; of: number };

/** A player's request to cancel, as the site shows it. */
export type CancelRequest = {
  id: string;
  status: 'pending' | 'declined';
  date: string;
  createdAt: string;
  sport: string;
  customerName: string;
  /** What the courts cost. */
  value: number;
  parts: { code: string; slot: string; courts: number[] }[];
};

/** Which courts go when some are cancelled: the highest numbers first. */
export function splitCourts(courts: number[], cancelCount: number) {
  const sorted = [...courts].sort((a, b) => a - b);
  const keepCount = sorted.length - cancelCount;
  return { keep: sorted.slice(0, keepCount), cancel: sorted.slice(keepCount) };
}

/** The time in a label, without the courts. */
export const getSlotTime = (slot: string) => slot.split('·')[0].trim();

/** The same label for other courts. Stays without numbers if it had none. */
export function withCourts(slot: string, courts: number[]): string {
  const time = getSlotTime(slot);
  if (extractExplicitCourts(slot).length === 0) return time;
  return `${time} · ${courts.length === 1 ? 'Court' : 'Courts'} ${courts.join(', ')}`;
}

/** Every hour a label covers: "14:00 - 16:00" is ["14:00 - 15:00", "15:00 - 16:00"]. */
export function getHours(slot: string): string[] {
  const hours: string[] = [];
  for (const [, from, to] of slot.matchAll(/(\d{2}):\d{2}\s*[-–]\s*(\d{2}):\d{2}/g)) {
    for (let h = Number(from); h < (Number(to) || 24); h++) {
      hours.push(`${pad(h)}:00 - ${pad((h + 1) % 24)}:00`);
    }
  }
  return hours;
}

/** "2 courts, 3 hours", adding the court hours when courts have different hours. */
export function describeAmount(
  language: Language,
  parts: { slot: string; courts: number[] }[]
): string {
  const courts = new Set(parts.flatMap((p) => p.courts)).size;
  const hours = new Set(parts.flatMap((p) => getHours(p.slot))).size;
  const courtHours = parts.reduce((n, p) => n + p.courts.length * getHours(p.slot).length, 0);
  const courtText =
    courts === 1 ? translate(language, '1 court') : translate(language, '{n} courts', { n: courts });
  if (hours === 0) return courtText;
  const text = `${courtText}, ${
    hours === 1 ? translate(language, '1 hour') : translate(language, '{n} hours', { n: hours })
  }`;
  return courtHours === courts * hours
    ? text
    : `${text} (${translate(language, '{n} court hours in total', { n: courtHours })})`;
}

// The hours of one checkout are saved one after another, seconds apart at most
const CHECKOUT_GAP_MS = 30_000;

type CheckoutRow = {
  venueKey: string;
  sport: string;
  date: string;
  createdAt?: string | null;
  slot: string;
};

/** Groups bookings made in one checkout: same venue, sport and day, saved together. */
export function groupCheckouts<T>(rows: T[], read: (row: T) => CheckoutRow): T[][] {
  const time = (row: T) => Date.parse(read(row).createdAt ?? '');
  const groups: T[][] = [];
  const latest = new Map<string, T[]>();
  for (const row of [...rows].sort((a, b) => (time(a) || 0) - (time(b) || 0))) {
    const { venueKey, sport, date } = read(row);
    const key = [venueKey, sport, date].join('|');
    const group = latest.get(key);
    // A missing time gives NaN, which is never within the gap
    if (group && time(row) - time(group[group.length - 1]) <= CHECKOUT_GAP_MS) {
      group.push(row);
    } else {
      const started = [row];
      latest.set(key, started);
      groups.push(started);
    }
  }
  groups.forEach((g) => g.sort((a, b) => read(a).slot.localeCompare(read(b).slot)));
  return groups;
}
