import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { buildBookingEmail, type EmailedBooking } from '@/lib/bookingEmail';
import { isLanguage, type Language } from '@/lib/i18n';
import { bangkokNow } from '@/lib/slots';
import { supabaseKey, supabaseUrl } from '@/lib/supabase';

export const maxDuration = 30;

const EVENTS = ['booked', 'cancelled', 'cancelled-by-venue'] as const;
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
type Email = { keys: string[]; to: string; content: ReturnType<typeof buildBookingEmail> };

const reply = (status: number, error?: string) =>
  NextResponse.json(error ? { error } : { sent: true }, { status });

const sameEmail = (a?: string | null, b?: string | null) =>
  Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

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

/** The sign-in email of a venue's owner. Players can't read it, so this needs the secret key. */
async function getOwnerEmail(admin: SupabaseClient, venueId: BookingRow['venue_id']) {
  if (venueId == null) return null;
  const { data: venue, error } = await admin
    .from('venues')
    .select('owner_id')
    .eq('id', venueId)
    .maybeSingle();
  if (error) console.error('Booking email: could not read the venue:', error);
  if (!venue?.owner_id) return null;
  const { data, error: userError } = await admin.auth.admin.getUserById(venue.owner_id);
  if (userError) console.error('Booking email: could not read the venue owner:', userError);
  return data.user?.email_confirmed_at ? data.user.email ?? null : null;
}

/** Which of these venues the signed-in person may act for. */
async function getManagedVenueIds(db: SupabaseClient, userId: string, rows: BookingRow[]) {
  const ids = [...new Set(rows.map((b) => b.venue_id).filter((id) => id != null))];
  const { data: isAdmin } = await db.rpc('is_motion_admin');
  if (isAdmin === true) return new Set(ids.map(String));
  const { data } = await db.from('venues').select('id').in('id', ids).eq('owner_id', userId);
  return new Set((data ?? []).map((v) => String(v.id)));
}

/**
 * Emails about bookings that were just made or cancelled:
 * - booked: the player (if signed in) and the venue's owner
 * - cancelled: the player who cancelled
 * - cancelled-by-venue: the customers, when their venue cancelled
 * Everything in the emails, and who gets them, comes from the database.
 */
export async function POST(req: NextRequest) {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
  if (!user || !pass) {
    console.error('Booking email not sent: GMAIL_USER or GMAIL_APP_PASSWORD is not set.');
    return reply(503, 'Email is not set up');
  }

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

  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  const admin = secretKey
    ? createClient(supabaseUrl!, secretKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  // With a sign-in, act as that person so the database's own rules decide what can be read
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  const db = token
    ? createClient(supabaseUrl!, supabaseKey!, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;
  const account = db ? (await db.auth.getUser(token)).data.user : null;
  const isSignedIn = Boolean(account?.email && account.email_confirmed_at);
  // A guest can only trigger the venue's email about a new booking
  if (!isSignedIn && (token || event !== 'booked')) return reply(401, 'Sign in first');
  const reader = isSignedIn ? db : admin;
  if (!reader) {
    console.error('Venue email not sent: SUPABASE_SECRET_KEY is not set.');
    return reply(503, 'Venue emails are not set up');
  }

  const query = reader
    .from('bookings')
    .select(
      'booking_code, venue_id, venue_name, sport, booking_date, booking_time, time_slot, total_amount, price, status, customer_name, customer_email'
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
  const own = rows.filter((b) => isSignedIn && sameEmail(b.customer_email, account?.email));
  const emails: Email[] = [];
  const add = (
    kind: Parameters<typeof buildBookingEmail>[0],
    to: string,
    group: BookingRow[],
    languages: Language[]
  ) => emails.push({ keys: sentKeys(kind, group), to, content: buildBookingEmail(kind, group, languages) });

  if (event === 'cancelled-by-venue') {
    const managed = await getManagedVenueIds(reader, account!.id, rows);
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
    const kind = event === 'booked' ? 'confirmed' : 'cancelled';
    for (const group of groupBookings(unsent(kind, own))) {
      add(kind, account!.email!, group, [language]);
    }
  }

  if (event === 'booked') {
    if (!admin) console.error('Venue email not sent: SUPABASE_SECRET_KEY is not set.');
    for (const group of admin ? groupBookings(unsent('new-booking', isSignedIn ? own : rows)) : []) {
      if (!isSignedIn) {
        const hourAgo = Date.now() - 60 * 60 * 1000;
        guestEmailTimes = guestEmailTimes.filter((time) => time > hourAgo);
        if (guestEmailTimes.length >= MAX_GUEST_EMAILS_PER_HOUR) break;
      }
      const owner = await getOwnerEmail(admin!, group[0].venue_id);
      if (!owner) continue;
      if (!isSignedIn) guestEmailTimes.push(Date.now());
      add('new-booking', owner, group, ENGLISH_AND_THAI);
    }
  }
  if (emails.length === 0) return reply(404, 'Nothing to send');

  const transport = nodemailer.createTransport({
    pool: true,
    maxConnections: 3,
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });
  const results = await Promise.all(
    emails.map(async ({ keys, to, content }) => {
      keys.forEach((key) => alreadySent.add(key));
      try {
        await transport.sendMail({ from: { name: 'Motion', address: user }, to, ...content });
        return true;
      } catch (err) {
        keys.forEach((key) => alreadySent.delete(key));
        console.error('Booking email failed:', err);
        return false;
      }
    })
  );
  transport.close();
  return results.every(Boolean) ? reply(200) : reply(502, 'Could not send every email');
}
