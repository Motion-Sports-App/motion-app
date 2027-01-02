import type { SupabaseClient } from '@supabase/supabase-js';

type VenueId = string | number | null;

/** The sign-in email of a venue's owner. Players can't read it, so this needs the secret key. */
export async function getOwnerEmail(admin: SupabaseClient, venueId: VenueId) {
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

/** Which of these venues someone may act for. `db` must be signed in as that person. */
export async function getManagedVenueIds(db: SupabaseClient, userId: string, venueIds: VenueId[]) {
  const ids = [...new Set(venueIds.filter((id) => id != null))];
  if (ids.length === 0) return new Set<string>();
  const { data: isAdmin } = await db.rpc('is_motion_admin');
  if (isAdmin === true) return new Set(ids.map(String));
  const { data } = await db.from('venues').select('id').in('id', ids).eq('owner_id', userId);
  return new Set((data ?? []).map((v) => String(v.id)));
}
