import type { SupabaseClient } from '@supabase/supabase-js';
import { after, NextRequest, NextResponse } from 'next/server';
import { buildBookingEmail } from '@/lib/bookingEmail';
import { getCourts, type CancelItem, type CancelRequest } from '@/lib/courtBookings';
import { isLanguage, type Language } from '@/lib/i18n';
import {
  cancelItems,
  isCancelled,
  previewItems,
  readBookings,
  readCheckout,
  slotOf,
  type BookingRow,
  type RequestItem,
} from '@/lib/server/cancellations';
import { getDisplayNames } from '@/lib/server/displayNames';
import { sendEmails } from '@/lib/server/mailer';
import { getAdminClient, getRequestUser, sameEmail } from '@/lib/server/requestAuth';
import { getManagedVenueIds, getOwnerEmail } from '@/lib/server/venueAccess';
import { bangkokNow, hasSlotStarted } from '@/lib/slots';

export const maxDuration = 30;

const MAX_ITEMS = 24;
// Each request emails the venue, so asking and withdrawing over and over has a limit
const MAX_REQUESTS_PER_HOUR = 10;

type RequestRow = {
  id: string;
  checkout_key: string;
  status: 'pending' | 'approved' | 'declined' | 'withdrawn' | 'closed';
  items: RequestItem[];
  venue_id: string;
  customer_email: string;
  booking_date: string;
  language: string;
  created_at: string;
};
const REQUEST_COLUMNS =
  'id, checkout_key, status, items, venue_id, customer_email, booking_date, language, created_at';

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });
const done = () => NextResponse.json({ ok: true });
const languageOf = (value: unknown): Language => (isLanguage(value) ? value : 'en');

function serverError(action: string, error: unknown) {
  console.error(`Cancellation requests: could not ${action}:`, error);
  return fail(500, 'Something went wrong');
}

/** The signed-in person and full database access, or the reply to send instead. */
async function start(req: NextRequest) {
  const { user } = await getRequestUser(req);
  if (!user) return { failure: fail(401, 'Sign in first') };
  const admin = getAdminClient();
  if (!admin) {
    console.error('Cancellation requests: SUPABASE_SECRET_KEY is not set.');
    return { failure: fail(503, 'Not set up') };
  }
  return { user, admin };
}

/** Adds what each request covers. Ones that no longer fit their booking are closed. */
async function describe(admin: SupabaseClient, requests: RequestRow[]): Promise<CancelRequest[]> {
  const codes = [...new Set(requests.flatMap((r) => r.items.map((i) => i.code)))];
  const rows = await readBookings(admin, codes);
  const names = await getDisplayNames(admin, rows);
  const outdated: string[] = [];
  const described = requests.flatMap((r): CancelRequest[] => {
    const parts = previewItems(rows, r.items, r.customer_email, r.venue_id);
    if (!parts) {
      if (r.status === 'pending') outdated.push(r.id);
      return [];
    }
    const index = rows.findIndex((b) => b.booking_code === parts[0].booking_code);
    return [
      {
        id: r.id,
        status: r.status === 'declined' ? 'declined' : 'pending',
        date: r.booking_date,
        createdAt: r.created_at,
        sport: parts[0].sport ?? '',
        customerName: names[index] ?? parts[0].customer_name ?? '',
        value: parts.reduce((sum, b) => sum + Number(b.total_amount || b.price || 0), 0),
        parts: parts.map((b) => ({
          code: b.booking_code,
          slot: slotOf(b),
          courts: getCourts(slotOf(b), b.court_count),
        })),
      },
    ];
  });
  if (outdated.length > 0) {
    const { error } = await admin
      .from('cancellation_requests')
      .update({ status: 'closed', decided_at: new Date().toISOString() })
      .in('id', outdated)
      .eq('status', 'pending');
    if (error) console.error('Cancellation requests: could not close old ones:', error);
  }
  return described;
}

/** With ?venue=, the requests that venue has to decide. Otherwise the player's own. */
export async function GET(req: NextRequest) {
  const { user, admin, failure } = await start(req);
  if (failure) return failure;
  const venueId = req.nextUrl.searchParams.get('venue');

  try {
    const query = admin.from('cancellation_requests').select(REQUEST_COLUMNS);
    if (venueId !== null) {
      if (!/^[\w-]{1,64}$/.test(venueId)) return fail(400, 'Invalid request');
      const managed = await getManagedVenueIds(user.db, user.id, [venueId]);
      if (!managed.has(venueId)) return fail(403, 'Not your venue');
      query.eq('venue_id', venueId).eq('status', 'pending');
    } else {
      query
        .eq('customer_email', user.email.toLowerCase())
        .neq('status', 'closed')
        .gte('booking_date', bangkokNow().date);
    }
    const { data, error } = await query.order('created_at', { ascending: true });
    if (error) throw error;
    // Only the newest request for each booking matters to the player
    const latest = new Map((data as RequestRow[]).map((r) => [r.checkout_key, r]));
    const shown =
      venueId !== null
        ? (data as RequestRow[])
        : [...latest.values()].filter((r) => r.status === 'pending' || r.status === 'declined');
    return NextResponse.json({ requests: await describe(admin, shown) });
  } catch (error) {
    return serverError('load', error);
  }
}

function readItems(value: unknown): CancelItem[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_ITEMS) return null;
  const valid = value.every(
    (i) =>
      typeof i?.code === 'string' &&
      /^[\w-]{1,64}$/.test(i.code) &&
      Number.isInteger(i.count) &&
      Number.isInteger(i.of) &&
      i.count > 0 &&
      i.count <= i.of
  );
  if (!valid || new Set(value.map((i) => i.code)).size !== value.length) return null;
  return value;
}

/**
 * A player asks to cancel some or all of one booking. They choose how many courts; the
 * highest numbers go first. Nothing is cancelled until the venue approves.
 */
export async function POST(req: NextRequest) {
  const { user, admin, failure } = await start(req);
  if (failure) return failure;
  const body = await req.json().catch(() => null);
  const items = readItems(body?.items);
  if (!items) return fail(400, 'Invalid request');

  try {
    // Venue owners can read their customers' bookings too, so check whose they are
    const rows = (await readBookings(admin, items.map((i) => i.code))).filter((b) =>
      sameEmail(b.customer_email, user.email)
    );
    const first = rows.find((b) => b.booking_code === items[0].code);
    if (!first?.booking_date || first.venue_id == null) return fail(409, 'This booking has changed');
    const checkout = await readCheckout(admin, first);
    const now = bangkokNow();
    const fits = items.every(({ code, of }) => {
      const row = checkout.find((b) => b.booking_code === code);
      return (
        row &&
        getCourts(slotOf(row), row.court_count).length === of &&
        !hasSlotStarted(row.booking_date!.slice(0, 10), slotOf(row), now)
      );
    });
    const venueId = String(first.venue_id);
    const wanted = items.map(({ code, count }) => ({ code, count }));
    const parts = previewItems(rows, wanted, user.email, venueId);
    if (!fits || !parts) return fail(409, 'This booking has changed');

    const email = user.email.toLowerCase();
    const recent = await admin
      .from('cancellation_requests')
      .select('id', { count: 'exact', head: true })
      .eq('customer_email', email)
      .gte('created_at', new Date(Date.now() - 60 * 60 * 1000).toISOString());
    if (recent.error) throw recent.error;
    if ((recent.count ?? 0) >= MAX_REQUESTS_PER_HOUR) return fail(429, 'Too many requests');

    const { error } = await admin.from('cancellation_requests').insert({
      checkout_key: checkout.map((b) => b.booking_code).sort()[0],
      items: wanted,
      venue_id: venueId,
      customer_email: email,
      booking_date: first.booking_date,
      language: languageOf(body.language),
    });
    if (error?.code === '23505') return fail(409, 'Already requested');
    if (error) throw error;

    after(async () => {
      // Venues without an owner account are looked after by Motion
      const to = (await getOwnerEmail(admin, venueId)) ?? process.env.GMAIL_USER?.trim();
      if (!to) return;
      const names = await getDisplayNames(admin, parts);
      const named = parts.map((b, i) => ({ ...b, customer_name: names[i] ?? b.customer_name }));
      await sendEmails([{ to, content: buildBookingEmail('cancel-request', named, ['en', 'th']) }]);
    });
    return done();
  } catch (error) {
    return serverError('save a request', error);
  }
}

/** The venue approves or declines a request, or the player withdraws it. */
export async function PATCH(req: NextRequest) {
  const { user, admin, failure } = await start(req);
  if (failure) return failure;
  const body = await req.json().catch(() => null);
  const action: unknown = body?.action;
  if (
    typeof body?.id !== 'string' ||
    !/^[0-9a-f-]{36}$/i.test(body.id) ||
    (action !== 'approve' && action !== 'decline' && action !== 'withdraw')
  ) {
    return fail(400, 'Invalid request');
  }

  try {
    const found = await admin
      .from('cancellation_requests')
      .select(REQUEST_COLUMNS)
      .eq('id', body.id)
      .maybeSingle();
    if (found.error) throw found.error;
    const request = found.data as RequestRow | null;
    const isAllowed =
      request &&
      (action === 'withdraw'
        ? sameEmail(request.customer_email, user.email)
        : (await getManagedVenueIds(user.db, user.id, [request.venue_id])).has(request.venue_id));
    if (!isAllowed) return fail(404, 'Request not found');

    const setStatus = (from: RequestRow['status'], to: RequestRow['status']) =>
      admin
        .from('cancellation_requests')
        .update({
          status: to,
          decided_at: to === 'pending' ? null : new Date().toISOString(),
          decided_by: to === 'pending' ? null : user.id,
        })
        .eq('id', request.id)
        .eq('status', from)
        .select('id');

    // Only one answer counts, even if two people press a button at once
    const status =
      action === 'approve' ? 'approved' : action === 'decline' ? 'declined' : 'withdrawn';
    const claimed = await setStatus('pending', status);
    if (claimed.error) throw claimed.error;
    if (claimed.data.length === 0) return fail(409, 'Already decided');
    if (action === 'withdraw') return done();

    const languages = [languageOf(request.language)];
    let rows: BookingRow[];
    let parts: BookingRow[] | null;
    let cancelled: BookingRow[] = [];
    try {
      rows = await readBookings(admin, request.items.map((i) => i.code));
      parts = previewItems(rows, request.items, request.customer_email, request.venue_id);
      if (parts && action === 'approve') {
        cancelled = await cancelItems(admin, rows, request.items);
      }
    } catch (error) {
      await setStatus(status, 'pending');
      throw error;
    }
    if (!parts) {
      await setStatus(status, 'closed');
      return fail(409, 'This booking has changed');
    }

    if (action === 'decline') {
      const content = buildBookingEmail('cancel-declined', parts, languages);
      after(async () => {
        await sendEmails([{ to: request.customer_email, content }]);
      });
      return done();
    }

    if (cancelled.length === 0) {
      await setStatus(status, 'pending');
      return fail(409, 'This booking has changed');
    }
    after(async () => {
      const left = await readCheckout(admin, rows[0]).catch(() => [] as BookingRow[]);
      const content = buildBookingEmail(
        'cancelled',
        cancelled,
        languages,
        left.filter((b) => !isCancelled(b))
      );
      await sendEmails([{ to: request.customer_email, content }]);
    });
    return cancelled.length === request.items.length
      ? done()
      : fail(409, 'Part of this booking has changed');
  } catch (error) {
    return serverError('update a request', error);
  }
}
