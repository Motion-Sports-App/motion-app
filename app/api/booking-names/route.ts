import { NextRequest, NextResponse } from 'next/server';
import { getDisplayNames } from '@/lib/server/displayNames';
import { getAdminClient, getRequestUser } from '@/lib/server/requestAuth';

/** The current display names of a venue's customers, by booking id. */
export async function POST(req: NextRequest) {
  const { user } = await getRequestUser(req);
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const venueId: unknown = body?.venueId;
  if (typeof venueId !== 'string' || !/^[\w-]{1,64}$/.test(venueId)) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const admin = getAdminClient();
  if (!admin) {
    console.error('Booking names: SUPABASE_SECRET_KEY is not set.');
    return NextResponse.json({ error: 'Not set up' }, { status: 503 });
  }

  // Read as the signed-in person, so they only get bookings they may already see
  const { data: bookings, error } = await user.db
    .from('bookings')
    .select('id, customer_name, customer_email')
    .eq('venue_id', venueId)
    .order('booking_date', { ascending: false });
  if (error) {
    console.error('Booking names: could not read the bookings:', error);
    return NextResponse.json({ error: 'Could not read the bookings' }, { status: 500 });
  }

  const displayNames = await getDisplayNames(admin, bookings);
  // Null means the saved name is the right one
  const names = Object.fromEntries(bookings.map((b, i) => [String(b.id), displayNames[i]]));
  return NextResponse.json({ names });
}
