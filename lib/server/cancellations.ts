import { randomUUID } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EmailedBooking } from '@/lib/bookingEmail';
import { getCourts, groupCheckouts, splitCourts, withCourts } from '@/lib/courtBookings';
import { sameEmail } from '@/lib/server/requestAuth';

export type BookingRow = EmailedBooking & {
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

/** How many courts to cancel in each booking. */
export type RequestItem = { code: string; count: number };

export const slotOf = (b: BookingRow) => b.time_slot || b.booking_time || '';
export const isCancelled = (b: BookingRow) => String(b.status).toLowerCase() === 'cancelled';
const share = (amount: number | string | null, part: number, whole: number) =>
  amount == null ? null : Math.round((Number(amount) * part * 100) / whole) / 100;

/** The same booking with only some of its courts. */
function withOnly(row: BookingRow, courts: number[], all: number[]) {
  const label = withCourts(slotOf(row), courts);
  return {
    time_slot: label,
    booking_time: label,
    court_count: courts.length,
    price: share(row.price, courts.length, all.length),
    total_amount: share(row.total_amount, courts.length, all.length),
  };
}

export async function readBookings(db: SupabaseClient, codes: string[]): Promise<BookingRow[]> {
  const rows: BookingRow[] = [];
  for (let i = 0; i < codes.length; i += 100) {
    const { data, error } = await db
      .from('bookings')
      .select(COLUMNS)
      .in('booking_code', codes.slice(i, i + 100));
    if (error) throw error;
    rows.push(...(data as BookingRow[]));
  }
  return rows;
}

/** Every booking from the same checkout as this one, including cancelled ones. */
export async function readCheckout(db: SupabaseClient, row: BookingRow): Promise<BookingRow[]> {
  const { data, error } = await db
    .from('bookings')
    .select(COLUMNS)
    .eq('customer_email', row.customer_email!)
    .eq('booking_date', row.booking_date!);
  if (error) throw error;
  return (
    groupCheckouts(data as BookingRow[], (b) => ({
      venueKey: String(b.venue_id ?? b.venue_name),
      sport: b.sport ?? '',
      date: b.booking_date ?? '',
      createdAt: b.created_at,
      slot: slotOf(b),
    })).find((group) => group.some((b) => b.booking_code === row.booking_code)) ?? [row]
  );
}

/**
 * What a request would cancel, as bookings with only those courts. Null if it no longer
 * fits, for example because the venue already cancelled part of it.
 */
export function previewItems(
  rows: BookingRow[],
  items: RequestItem[],
  customerEmail: string,
  venueId: string
): BookingRow[] | null {
  const parts = items.map(({ code, count }) => {
    const row = rows.find((b) => b.booking_code === code);
    if (!row || isCancelled(row) || String(row.venue_id) !== venueId) return null;
    if (!sameEmail(row.customer_email, customerEmail)) return null;
    const all = getCourts(slotOf(row), row.court_count);
    if (count > all.length) return null;
    return { ...row, ...withOnly(row, splitCourts(all, count).cancel, all) };
  });
  return parts.every((p) => p !== null) ? (parts as BookingRow[]) : null;
}

/** Cancels courts, the highest numbers first. Returns what was cancelled and what is left. */
export async function cancelItems(admin: SupabaseClient, rows: BookingRow[], items: RequestItem[]) {
  const cancelled: BookingRow[] = [];
  for (const { code, count } of items) {
    const row = rows.find((b) => b.booking_code === code)!;
    const all = getCourts(slotOf(row), row.court_count);
    const { keep, cancel } = splitCourts(all, count);
    const kept = {
      ...withOnly(row, keep, all),
      points_earned: Math.floor((Number(row.points_earned || 0) * keep.length) / all.length),
    };
    // Only if it is still as it was read, so two changes can't overlap
    const update = admin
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

    const gone = withOnly(row, cancel, all);
    cancelled.push({ ...row, ...gone });
    if (keep.length === 0) continue;

    // The courts are free by now. This keeps the cancelled ones in the booking history.
    const { error: historyError } = await admin.from('bookings').insert({
      booking_code: `BK-${randomUUID().slice(0, 6).toUpperCase()}`,
      venue_id: row.venue_id,
      venue_name: row.venue_name,
      sport: row.sport,
      booking_date: row.booking_date,
      ...gone,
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
  return cancelled;
}
