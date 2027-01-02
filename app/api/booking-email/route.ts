import { NextRequest, NextResponse } from 'next/server';
import { buildBookingEmail, type EmailedBooking } from '@/lib/bookingEmail';
import { isLanguage, type Language } from '@/lib/i18n';
import { getDisplayNames } from '@/lib/server/displayNames';
import { canSendEmail, sendEmails, type Email } from '@/lib/server/mailer';
import { getAdminClient, getRequestUser, sameEmail } from '@/lib/server/requestAuth';
import { getManagedVenueIds, getOwnerEmail } from '@/lib/server/venueAccess';
import { bangkokNow } from '@/lib/slots';

export const maxDuration = 30;

const EVENTS = ['booked', 'cancelled-by-venue'] as const;
type BookingEvent = (typeof EVENTS)[number];

const MAX_BOOKINGS = 200;
// Only a booking that was just made gets an email, so old ones can't be resent
const MAX_AGE_MS = 10 * 60 * 1000;
// Guests aren't signed in, so limit how much of Gmail's daily allowance they can use
const MAX_GUEST_EMAILS_PER_HOUR = 30;

// The reader's language isn't known when someone else's action triggers the email
const ENGLISH_AND_THAI: Language[] = ['en', 'th'];

// These last while this server instance is running
const alreadySent = new Set<string>();
let guestEmailTimes: number[] = [];

type BookingRow = EmailedBooking & {
  venue_id: string | number | null;
  customer_email: string | null;
  status: string | null;
};

const reply = (status: number, error?: string) =>
  NextResponse.json(error ? { error } : { sent: true }, { status });

/** Bookings that belong in one email: same customer, venue and day. */
function groupBookings(rows: BookingRow[]): BookingRow[][] {
  const groups = new Map<string, BookingRow[]>();
  for (const row of rows) {
    const key = [row.customer_email?.trim().toLowerCase(), row.venue_id, row.booking_date].join('|');
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()];
}

/** Drops bookings this kind of email already covered. */
const unsent = (kind: string, rows: BookingRow[]) =>
  rows.filter((b) => !alreadySent.has(`${kind}:${b.booking_code}`));
const sentKeys = (kind: string, rows: BookingRow[]) =>
  rows.map((b) => `${kind}:${b.booking_code}`);

/**
 * Emails about bookings that were just made or cancelled:
 * - booked: the player (if signed in) and the venue's owner
 * - cancelled-by-venue: the customers, when their venue cancelled
 * Requests to cancel, and their answers, are emailed by /api/cancel-requests.
 * Everything in the emails, and who gets them, comes from the database.
 */
export async function POST(req: NextRequest) {
  if (!canSendEmail()) return reply(503, 'Email is not set up');

  const body = await req.json().catch(() => null);
  const codes: unknown = body?.bookingCodes;
  const event: BookingEvent = body?.event ?? 'booked';
  if (
    !EVENTS.includes(event) ||
    !Array.isArray(codes) ||
    codes.length === 0 ||
    codes.length > MAX_BOOKINGS ||
    !codes.every((c) => typeof c === 'string' && /^[\w-]{1,64}$/.test(c))
  ) {
    return reply(400, 'Invalid request');
  }
  const language = isLanguage(body.language) ? body.language : 'en';

  const admin = getAdminClient();
  const { hasToken, user } = await getRequestUser(req);
  // A guest can only trigger the venue's email about a new booking
  if (!user && (hasToken || event !== 'booked')) return reply(401, 'Sign in first');
  const reader = user ? user.db : admin;
  if (!reader) {
    console.error('Venue email not sent: SUPABASE_SECRET_KEY is not set.');
    return reply(503, 'Venue emails are not set up');
  }

  const query = reader
    .from('bookings')
    .select(
      'booking_code, venue_id, venue_name, sport, booking_date, booking_time, time_slot, court_count, total_amount, price, status, customer_name, customer_email'
    )
    .in('booking_code', codes);
  const { data, error } = await (event === 'booked'
    ? query.gte('created_at', new Date(Date.now() - MAX_AGE_MS).toISOString())
    : query.gte('booking_date', bangkokNow().date));
  if (error) {
    console.error('Booking email: could not read the booking:', error);
    return reply(500, 'Could not read the booking');
  }

  const rows = ((data ?? []) as BookingRow[]).filter(
    (b) => (String(b.status).toLowerCase() === 'cancelled') === (event !== 'booked')
  );
  const own = rows.filter((b) => user && sameEmail(b.customer_email, user.email));
  const emails: (Email & { keys: string[] })[] = [];
  const add = (
    kind: Parameters<typeof buildBookingEmail>[0],
    to: string,
    group: BookingRow[],
    languages: Language[]
  ) => emails.push({ keys: sentKeys(kind, group), to, content: buildBookingEmail(kind, group, languages) });

  if (event === 'cancelled-by-venue') {
    const managed = await getManagedVenueIds(
      reader,
      user!.id,
      rows.map((b) => b.venue_id)
    );
    // Walk-ins are saved under the venue's own address, so there is nobody to tell
    const customers = rows.filter(
      (b) =>
        managed.has(String(b.venue_id)) &&
        !own.includes(b) &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.customer_email?.trim() ?? '') &&
        !sameEmail(b.customer_email, 'frontdesk@motion.app')
    );
    for (const group of groupBookings(unsent(event, customers))) {
      add(event, group[0].customer_email!.trim(), group, ENGLISH_AND_THAI);
    }
  } else {
    for (const group of groupBookings(unsent('confirmed', own))) {
      add('confirmed', user!.email, group, [language]);
    }
  }

  if (event === 'booked') {
    if (!admin) console.error('Venue email not sent: SUPABASE_SECRET_KEY is not set.');
    for (const group of admin ? groupBookings(unsent('new-booking', user ? own : rows)) : []) {
      if (!user) {
        const hourAgo = Date.now() - 60 * 60 * 1000;
        guestEmailTimes = guestEmailTimes.filter((time) => time > hourAgo);
        if (guestEmailTimes.length >= MAX_GUEST_EMAILS_PER_HOUR) break;
      }
      const owner = await getOwnerEmail(admin!, group[0].venue_id);
      if (!owner) continue;
      if (!user) guestEmailTimes.push(Date.now());
      const names = await getDisplayNames(admin!, group);
      const named = group.map((b, i) => ({ ...b, customer_name: names[i] ?? b.customer_name }));
      add('new-booking', owner, named, ENGLISH_AND_THAI);
    }
  }
  if (emails.length === 0) return reply(404, 'Nothing to send');

  emails.forEach(({ keys }) => keys.forEach((key) => alreadySent.add(key)));
  const results = await sendEmails(emails);
  // Forget the ones that failed, so they can be tried again
  emails.forEach(({ keys }, i) => {
    if (!results[i]) keys.forEach((key) => alreadySent.delete(key));
  });
  return results.every(Boolean) ? reply(200) : reply(502, 'Could not send every email');
}
