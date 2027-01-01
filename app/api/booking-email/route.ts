import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { buildBookingEmail } from '@/lib/bookingEmail';
import { isLanguage } from '@/lib/i18n';
import { supabaseKey, supabaseUrl } from '@/lib/supabase';

export const maxDuration = 30;

// One checkout books at most every hour of a day
const MAX_BOOKINGS = 24;
// Only a booking that was just made gets an email, so old ones can't be resent
const MAX_AGE_MS = 10 * 60 * 1000;

// Stops repeats while this server instance is running
const alreadySent = new Set<string>();

const reply = (status: number, error?: string) =>
  NextResponse.json(error ? { error } : { sent: true }, { status });

/**
 * Emails a signed-in player the bookings they just made. Everything in the email
 * comes from the database, and it only ever goes to the player's own address.
 */
export async function POST(req: NextRequest) {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
  if (!user || !pass) {
    console.error('Booking email not sent: GMAIL_USER or GMAIL_APP_PASSWORD is not set.');
    return reply(503, 'Email is not set up');
  }

  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return reply(401, 'Sign in first');

  const body = await req.json().catch(() => null);
  const codes: unknown = body?.bookingCodes;
  if (
    !Array.isArray(codes) ||
    codes.length === 0 ||
    codes.length > MAX_BOOKINGS ||
    !codes.every((c) => typeof c === 'string' && /^[\w-]{1,64}$/.test(c))
  ) {
    return reply(400, 'Invalid booking codes');
  }
  const language = isLanguage(body.language) ? body.language : 'en';

  // Acts as the player, so the database's own rules decide what can be read
  const db = createClient(supabaseUrl!, supabaseKey!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: auth } = await db.auth.getUser(token);
  const email = auth.user?.email;
  if (!email || !auth.user?.email_confirmed_at) return reply(401, 'Sign in first');

  const { data, error } = await db
    .from('bookings')
    .select(
      'booking_code, venue_name, sport, booking_date, booking_time, time_slot, total_amount, price, status, customer_email'
    )
    .in('booking_code', codes)
    .gte('created_at', new Date(Date.now() - MAX_AGE_MS).toISOString());
  if (error) {
    console.error('Booking email: could not read the booking:', error);
    return reply(500, 'Could not read the booking');
  }

  // Venue owners can read their customers' bookings too, so check whose it is
  const bookings = (data ?? []).filter(
    (b) =>
      String(b.customer_email).toLowerCase() === email.toLowerCase() &&
      String(b.status).toLowerCase() !== 'cancelled' &&
      !alreadySent.has(b.booking_code)
  );
  if (bookings.length === 0) return reply(404, 'No new booking to send');

  bookings.forEach((b) => alreadySent.add(b.booking_code));
  try {
    await nodemailer
      .createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user, pass },
        connectionTimeout: 10_000,
        socketTimeout: 15_000,
      })
      .sendMail({
        from: { name: 'Motion', address: user },
        to: email,
        ...buildBookingEmail(bookings, language),
      });
  } catch (err) {
    bookings.forEach((b) => alreadySent.delete(b.booking_code));
    console.error('Booking email failed:', err);
    return reply(502, 'Could not send the email');
  }
  return reply(200);
}
