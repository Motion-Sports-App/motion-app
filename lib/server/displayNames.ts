import type { SupabaseClient } from '@supabase/supabase-js';

const normalize = (text?: string | null) => (text ?? '').trim().toLowerCase();

type Profile = {
  id: string;
  email: string | null;
  display_name: string | null;
  full_name: string | null;
};

/**
 * The customer's current display name for each booking, or null to keep the saved name.
 * Bookings store the name the player had when booking. Names typed in for walk-ins are
 * kept, because those bookings are saved under the staff member's own account.
 */
export async function getDisplayNames(
  admin: SupabaseClient,
  bookings: { customer_name: string | null; customer_email: string | null }[]
): Promise<(string | null)[]> {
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

  return Promise.all(
    bookings.map(async (b) => {
      const email = normalize(b.customer_email);
      const profile = profiles.get(email);
      const displayName = profile?.display_name?.trim();
      const booked = normalize(b.customer_name);
      if (!profile || !displayName || !booked) return null;
      const isOwnName =
        [profile.full_name, displayName, email.split('@')[0]].map(normalize).includes(booked) ||
        (await getSignInNames(profile.id)).includes(booked);
      return isOwnName ? displayName : null;
    })
  );
}
