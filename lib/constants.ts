import type { Sport } from '@/lib/data';

// The public address of the live site. Change it here when Motion gets its own domain.
export const SITE_URL = 'https://motion-starter-two.vercel.app';

export const DEFAULT_VENUE_IMAGE = '/images/default-venue.jpg';
export function resolveVenueImage(rawUrl?: string | null): string {
  const url = rawUrl?.trim();
  if (!url) return DEFAULT_VENUE_IMAGE;
  if (
    url.toUpperCase().includes('YOUR_ACTUAL_PUBLIC_URL') ||
    url.startsWith('http://YOUR_') ||
    url.startsWith('https://YOUR_')
  ) {
    return DEFAULT_VENUE_IMAGE;
  }
  if (url.startsWith('/') || /^https?:\/\//i.test(url)) {
    return url;
  }
  return DEFAULT_VENUE_IMAGE;
}

export const ALL_BOOKING_SLOTS = [
  '00:00 - 01:00',
  '01:00 - 02:00',
  '02:00 - 03:00',
  '03:00 - 04:00',
  '04:00 - 05:00',
  '05:00 - 06:00',
  '06:00 - 07:00',
  '07:00 - 08:00',
  '08:00 - 09:00',
  '09:00 - 10:00',
  '10:00 - 11:00',
  '11:00 - 12:00',
  '12:00 - 13:00',
  '13:00 - 14:00',
  '14:00 - 15:00',
  '15:00 - 16:00',
  '16:00 - 17:00',
  '17:00 - 18:00',
  '18:00 - 19:00',
  '19:00 - 20:00',
  '20:00 - 21:00',
  '21:00 - 22:00',
  '22:00 - 23:00',
  '23:00 - 00:00',
];

export const SPORTS_LIST: { name: Sport; icon: string }[] = [
  { name: 'All sports', icon: '✳' },
  { name: 'Badminton', icon: '🏸' },
  { name: 'Tennis', icon: '🎾' },
  { name: 'Basketball', icon: '🏀' },
  { name: 'Futsal', icon: '⚽' },
];

// lib/utils.ts
export const money = (n?: number | null) => {
  const val = Number(n);
  return `฿${isNaN(val) ? 0 : val.toLocaleString('en-US')}`;
};