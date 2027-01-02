import { randomUUID } from 'crypto';
import { after, NextRequest, NextResponse } from 'next/server';
import { buildBookingEmail, type EmailedBooking } from '@/lib/bookingEmail';
import { getCourts, groupCheckouts, withCourts } from '@/lib/courtBookings';
import { isLanguage } from '@/lib/i18n';
import { sendEmails } from '@/lib/server/mailer';
import { getAdminClient, getRequestUser, sameEmail } from '@/lib/server/requestAuth';
import { bangkokNow, hasSlotStarted } from '@/lib/slots';

export const maxDuration = 30;

type Row = EmailedBooking & {
  id: string | number;
  venue_id: string | number | null;
  customer_email: string | null;
  customer_phone: string | null;
  user_id: string | null;
  points_earned: number | null;
  status: string | null;
  created_at: string | null;
};
const COLUMNS =
  'id, booking_code, venue_id, venue_name, sport, booking_date, booking_time, time_slot, court_count, total_amount, price, status, customer_name, customer_email, customer_phone, user_id, points_earned, created_at';

const MAX_ITEMS = 24;

const reply = (status: number, error?: string) =>
  NextResponse.json(error ? { error } : { cancelled: true }, { status });

const slotOf = (b: Row) => b.time_slot || b.booking_time || '';
const isCancelled = (b: Row) => String(b.status).toLowerCase() === 'cancelled';
const share = (amount: number | string | null, part: number, whole: number) =>
  amount == null ? null : Math.round((Number(amount) * part * 100) / whole) / 100;

type Item = { code: string; courts: number[] };
function readItems(value: unknown): Item[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_ITEMS) return null;
  const valid = value.every(
    (i) =>
      typeof i?.code === 'string' &&
      /^[\w-]{1,64}$/.test(i.code) &&
      Array.isArray(i.courts) &&
      i.courts.length > 0 &&
      i.courts.length <= 100 &&
      i.courts.every((c: unknown) => Number.isInteger(c)) &&
      new Set(i.courts).size === i.courts.length
  );
  if (!valid || new Set(value.map((i) => i.code)).size !== value.length) return null;
  return value;
}

/**
 * A player cancels all or some of the courts and hours of one booking, and gets one
 * email about it. Nothing is changed unless every part can be cancelled.
 */
export async function POST(req: NextRequest) {
  const { user } = await getRequestUser(req);
  if (!user) return reply(401, 'Sign in first');

  const body = await req.json().catch(() => null);
  const items = readItems(body?.items);
  if (!items) return reply(400, 'Invalid request');
  const language = isLanguage(body.language) ? body.language : 'en';

  const chosen = await user.db
    .from('bookings')
    .select(COLUMNS)
    .in('booking_code', items.map((i) => i.code));
  if (chosen.error) {
    console.error('Cancel booking: could not read the bookings:', chosen.error);
    return reply(500, 'Could not read the booking');
  }
  // Venue owners can read their customers' bookings too, so check whose they are
  const rows = (chosen.data as Row[]).filter((b) => sameEmail(b.customer_email, user.email));
  const now = bangkokNow();
  const parts = items.map(({ code, courts }) => {
    const row = rows.find((b) => b.booking_code === code);
    if (!row || isCancelled(row) || !row.booking_date) return null;
    if (hasSlotStarted(row.booking_date.slice(0, 10), slotOf(row), now)) return null;
    const all = getCourts(slotOf(row), row.court_count);
    if (!courts.every((c) => all.includes(c))) return null;
    return { row, all, cancel: all.filter((c) => courts.includes(c)), keep: all.filter((c) => !courts.includes(c)) };
  });
  const [first] = parts;
  if (
    !first ||
    !parts.every(
      (p) => p && p.row.venue_id === first.row.venue_id && p.row.booking_date === first.row.booking_date
    )
  ) {
    return reply(409, 'This booking has changed');
  }

  // The rest of the same checkout, for the "still booked" part of the email
  const sameDay = await user.db
    .from('bookings')
    .select(COLUMNS)
    .eq('customer_email', first.row.customer_email!)
    .eq('booking_date', first.row.booking_date!);
  const checkout =
    groupCheckouts((sameDay.data ?? []) as Row[], (b) => ({
      venueKey: String(b.venue_id ?? b.venue_name),
      sport: b.sport ?? '',
      date: b.booking_date ?? '',
      createdAt: b.created_at,
      slot: slotOf(b),
    })).find((group) => group.some((b) => b.booking_code === first.row.booking_code)) ?? [];

  const db = getAdminClient() ?? user.db;
  const cancelled: Row[] = [];
  const stillBooked = new Map(
    checkout.filter((b) => !isCancelled(b)).map((b) => [b.booking_code, b])
  );

  for (const part of parts) {
    const { row, all, cancel, keep } = part!;
    const piece = (courts: number[]) => {
      const label = withCourts(slotOf(row), courts);
      return {
        time_slot: label,
        booking_time: label,
        court_count: courts.length,
        price: share(row.price, courts.length, all.length),
        total_amount: share(row.total_amount, courts.length, all.length),
      };
    };
    const kept = {
      ...piece(keep),
      points_earned: Math.floor((Number(row.points_earned || 0) * keep.length) / all.length),
    };
    // Only if it is still as it was read, so two requests can't both change it
    const update = db
      .from('bookings')
      .update(keep.length === 0 ? { status: 'Cancelled' } : kept)
      .eq('id', row.id);
    for (const column of ['status', 'time_slot'] as const) {
      if (row[column] === null) update.is(column, null);
      else update.eq(column, row[column]);
    }
    const { data: changed, error } = await update.select('id');
    if (error || !changed?.length) {
      if (error) console.error('Cancel booking: could not update:', error);
      continue;
    }

    cancelled.push({ ...row, ...piece(cancel) });
    if (keep.length === 0) {
      stillBooked.delete(row.booking_code);
      continue;
    }
    stillBooked.set(row.booking_code, { ...row, ...kept });

    // The courts are free by now. This keeps the cancelled ones in the booking history.
    const { error: historyError } = await db.from('bookings').insert({
      booking_code: `BK-${randomUUID().slice(0, 6).toUpperCase()}`,
      venue_id: row.venue_id,
      venue_name: row.venue_name,
      sport: row.sport,
      booking_date: row.booking_date,
      ...piece(cancel),
      status: 'Cancelled',
      customer_name: row.customer_name,
      customer_email: row.customer_email,
      customer_phone: row.customer_phone,
      user_id: row.user_id,
      points_earned: 0,
      created_at: row.created_at,
    });
    if (historyError) console.error('Cancel booking: could not save the history:', historyError);
  }

  if (cancelled.length > 0) {
    const content = buildBookingEmail('cancelled', cancelled, [language], [...stillBooked.values()]);
    // Sent after the reply, so the player doesn't wait for Gmail
    after(async () => {
      await sendEmails([{ to: user.email, content }]);
    });
  }
  return cancelled.length === parts.length ? reply(200) : reply(409, 'This booking has changed');
}
