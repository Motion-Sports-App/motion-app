import { supabase } from '@/lib/supabase';

export type SportEntry = {
  sport: string;
  level: 'Casual' | 'Intermediate' | 'Club' | 'Competitive';
};

export type UserProfile = {
  id: string;
  email: string;
  phone?: string | null;
  full_name: string;
  display_name: string;
  avatar_url: string;
  bio: string;
  home_area: string;
  handedness: string;
  preferred_format: string;
  open_to_match: boolean;
  sports: SportEntry[];
  gear: string[];
};

/** Every profile column but email and phone, which only their owner can read. */
export const PROFILE_COLUMNS =
  'id, full_name, display_name, avatar_url, bio, home_area, handedness, preferred_format, open_to_match, sports, gear, created_at, updated_at';

/** The signed-in user's own email and phone. */
async function getOwnContact(
  userId: string
): Promise<{ email: string; phone: string | null }> {
  let { data, error } = await supabase.rpc('my_contact').maybeSingle();
  if (error?.code === 'PGRST202') {
    // The database update that adds my_contact has not been run yet
    ({ data, error } = await supabase
      .from('profiles')
      .select('email, phone')
      .eq('id', userId)
      .maybeSingle());
  }
  if (error) console.error('Error reading contact details:', error);
  const contact = data as { email?: string; phone?: string | null } | null;
  return { email: contact?.email || '', phone: contact?.phone ?? null };
}

export const profileService = {
  async getOrCreate(user: any): Promise<UserProfile | null> {
    if (!user?.id) return null;

    const readProfile = () =>
      supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', user.id).maybeSingle();
    const [{ data, error }, contact] = await Promise.all([
      readProfile(),
      getOwnContact(user.id),
    ]);

    if (data) {
      return {
        ...data,
        email: contact.email || user.email || '',
        phone: contact.phone,
        display_name:
          data.display_name ||
          data.full_name ||
          user.email?.split('@')[0] ||
          'Player',
        avatar_url: data.avatar_url || '',
        sports:
          Array.isArray(data.sports) && data.sports.length > 0
            ? data.sports
            : [{ sport: 'Badminton', level: 'Intermediate' }],
        gear: Array.isArray(data.gear) ? data.gear : [],
      } as UserProfile;
    }

    if (error) {
      console.error('Error reading profile:', error);
    }

    const meta = user.user_metadata || {};
    const defaultFull = meta.full_name || meta.name || '';
    const defaultDisplay =
      defaultFull || user.email?.split('@')[0] || 'Player';

    const newRow: UserProfile = {
      id: user.id,
      email: user.email || '',
      full_name: defaultFull,
      display_name: defaultDisplay,
      avatar_url: '', // Always defaults to empty so DefaultAvatar silhouette shows
      bio: '',
      home_area: '',
      handedness: 'Right-handed',
      preferred_format: 'Doubles',
      open_to_match: true,
      sports: [{ sport: 'Badminton', level: 'Intermediate' }],
      gear: [],
    };

    const { data: inserted, error: insertError } = await supabase
      .from('profiles')
      .insert(newRow)
      .select(PROFILE_COLUMNS)
      .single();

    if (insertError?.code === '23505') {
      // Created meanwhile, e.g. by another tab
      const { data: existing } = await readProfile();
      return existing ? ({ ...newRow, ...existing } as UserProfile) : newRow;
    }
    if (insertError) {
      console.error('Error creating profile:', insertError);
      return newRow;
    }

    return { ...newRow, ...inserted } as UserProfile;
  },

  async update(
    userId: string,
    updates: Partial<Omit<UserProfile, 'id' | 'email'>>
  ): Promise<{ profile: UserProfile | null; error: string | null }> {
    const { data, error } = await supabase
      .from('profiles')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)
      .select(PROFILE_COLUMNS)
      .single();

    if (error) {
      return { profile: null, error: error.message };
    }

    // Keep Supabase Auth user_metadata in sync so session snapshots never hold stale avatars
    if (
      updates.avatar_url !== undefined ||
      updates.display_name !== undefined ||
      updates.full_name !== undefined
    ) {
      const metaPatch: Record<string, any> = {};
      if (updates.avatar_url !== undefined) {
        metaPatch.avatar_url = updates.avatar_url;
      }
      if (updates.display_name !== undefined) {
        metaPatch.display_name = updates.display_name;
      }
      if (updates.full_name !== undefined) {
        metaPatch.full_name = updates.full_name;
      }
      await supabase.auth.updateUser({ data: metaPatch }).catch(() => {});
    }

    const contact = await getOwnContact(userId);
    return { profile: { ...data, ...contact } as UserProfile, error: null };
  },

  async uploadAvatarBlob(
    userId: string,
    blob: Blob,
    fallbackDataUrl: string
  ): Promise<string> {
    const filePath = `${userId}/avatar-${Date.now()}.jpg`;
    const { error } = await supabase.storage
      .from('avatars')
      .upload(filePath, blob, {
        contentType: 'image/jpeg',
        upsert: true,
      });

    if (error) {
      console.warn('Storage upload fallback:', error.message);
      return fallbackDataUrl;
    }

    const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
    return `${data.publicUrl}?t=${Date.now()}`;
  },
};