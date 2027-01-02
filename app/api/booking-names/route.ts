import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient, getRequestUser } from '@/lib/server/requestAuth';

const normalize = (text?: string | null) => (text ?? '').trim().toLowerCase();

type Profile = {
  id: string;
  email: string | null;
  display_name: string | null;
  full_name: string | null;
};

/**
 * The current display names of a venue's customers, by booking id. Bookings store the
 * name the player had when booking. Names typed in for walk-ins are left out, because
 * those bookings are saved under the staff member's own account.
 */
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

  // Players can't read each other's emails, so this needs the secret key
  const emails = [
    ...new Set(bookings.flatMap((b) => [b.customer_email?.trim(), normalize(b.customer_email)])),
  ].filter(Boolean);
  const profiles = new Map<string, Profile>();
  for (let i = 0; i < emails.length; i += 100) {
    const { data, error: profileError } = await admin
      .from('profiles')
      .select('id, email, display_name, full_name')
      .in('email', emails.slice(i, i + 100));
    if (profileError) console.error('Booking names: could not read profiles:', profileError);
    (data as Profile[] | null)?.forEach((p) => profiles.set(normalize(p.email), p));
  }

  // The name from someone's sign-in can differ from their profile. Look it up only if needed.
  const signInNames = new Map<string, Promise<string[]>>();
  const getSignInNames = (id: string) => {
    let names = signInNames.get(id);
    if (!names) {
      names = admin.auth.admin
        .getUserById(id)
        .then(({ data }) =>
          [data.user?.user_metadata?.full_name, data.user?.user_metadata?.name].map(normalize)
        );
      signInNames.set(id, names);
    }
    return names;
  };

  const names: Record<string, string> = {};
  await Promise.all(
    bookings.map(async (b) => {
      const email = normalize(b.customer_email);
      const profile = profiles.get(email);
      const displayName = profile?.display_name?.trim();
      if (!profile || !displayName) return;
      const booked = normalize(b.customer_name);
      const isOwnName =
        [profile.full_name, displayName, email.split('@')[0]].map(normalize).includes(booked) ||
        (await getSignInNames(profile.id)).includes(booked);
      if (booked && isOwnName) names[String(b.id)] = displayName;
    })
  );
  return NextResponse.json({ names });
}
