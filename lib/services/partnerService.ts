import { supabase } from '@/lib/supabase';

export interface SportConfig {
  total_courts: number;
  price_per_hour: number;
  operating_hours?: OperatingHours;
}

export interface VenueApplicationData {
  name: string;
  sport: string;
  sports?: string[];
  sportConfigs?: Record<string, SportConfig>;
  area: string;
  address: string;
  totalCourts: number;
  price: number;
  description?: string;
  applicantEmail?: string;
}

export interface CoachingExperienceItem {
  id: string;
  organization: string;
  role: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  description: string;
}

export interface CoachApplicationData {
  coachName: string;
  coachEmail: string;
  sport: string;
  whyHireYou: string;
  experiences: CoachingExperienceItem[];
}

export interface CoachVenueAffiliation {
  id: string;
  coach_user_id: string | null;
  coach_name: string;
  /** Only filled in for Motion admins. */
  coach_email?: string;
  sport: string;
  hourly_rate: number;
  bio?: string;
  coaching_experiences?: CoachingExperienceItem[];
  employment_type?: string;
  venue_id?: string | null;
  venue_name?: string | null;
  initiated_by?: 'coach' | 'venue';
  status:
    | 'pending_motion_approval'
    | 'pending_venue_approval'
    | 'pending_coach_approval'
    | 'approved'
    | 'rejected';
  created_at?: string;
}

/** Every coach_venue_affiliations column but coach_email, which is private. */
const AFFILIATION_COLUMNS =
  'id, coach_user_id, coach_name, sport, hourly_rate, bio, coaching_experiences, employment_type, venue_id, venue_name, initiated_by, status, created_at';

/** Adds coach emails, which the database only gives to Motion admins. */
async function withCoachEmails(
  rows: CoachVenueAffiliation[]
): Promise<CoachVenueAffiliation[]> {
  const { data, error } = await supabase.rpc('coach_emails');
  if (error) console.error('Coach emails error:', error);
  const emails = new Map(
    ((data || []) as any[]).map((r) => [String(r.affiliation_id), r.email])
  );
  return rows.map((row) => ({ ...row, coach_email: emails.get(String(row.id)) }));
}

export interface CoachSearchResult {
  coach_user_id: string;
  coach_name: string;
  display_name: string;
  full_name: string;
  avatar_url: string;
  primary_sport: string;
  bio: string;
}

export interface OperatingHours {
  open_time: string;
  close_time: string;
  slot_duration_minutes?: number;
  days_open?: string[];
  [key: string]: any;
}

export interface MatrixData {
  total_courts: number;
  price?: number;
  price_per_hour?: number;
  operating_hours: OperatingHours;
  sports?: string[];
  sport_configs?: Record<string, SportConfig>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const partnerService = {
  /**
   * Email notification hook for coach affiliation events.
   * Wire up Resend / SendGrid / Supabase Edge Function here once your email service is live.
   */
  async notifyCoachAffiliationEvent(payload: {
    event: 'venue_invited_coach' | 'venue_approved_coach';
    coachUserId?: string | null;
    coachName: string;
    venueName: string;
    sport: string;
  }) {
    if (!payload.coachUserId) return;
    // The server must look the email address up: browsers can't read it.
    // TODO: Invoke email edge function or API route here, e.g.:
    // await supabase.functions.invoke('send-affiliation-email', { body: payload });
    console.info('[Affiliation Email Hook Queued]', payload);
  },

  async getUserApplicationStatuses(userId: string) {
    try {
      const [venueRes, coachRes] = await Promise.all([
        supabase
          .from('venue_applications')
          .select('status')
          .eq('user_id', userId)
          .in('status', ['pending', 'pending_motion_approval', 'approved'])
          .order('created_at', { ascending: false })
          .limit(1),
        supabase
          .from('coach_venue_affiliations')
          .select('status')
          .eq('coach_user_id', userId)
          .is('venue_id', null)
          .in('status', ['pending', 'pending_motion_approval', 'approved'])
          .order('created_at', { ascending: false })
          .limit(1),
      ]);

      return {
        venueStatus: venueRes.data?.[0]?.status || null,
        coachStatus: coachRes.data?.[0]?.status || null,
      };
    } catch (error) {
      console.error('getUserApplicationStatuses Error:', error);
      return { venueStatus: null, coachStatus: null };
    }
  },

  async submitVenueApplication(userId: string, data: VenueApplicationData) {
    try {
      const { data: existing, error: checkError } = await supabase
        .from('venue_applications')
        .select('id, status')
        .eq('user_id', userId)
        .in('status', ['pending', 'pending_motion_approval', 'approved'])
        .limit(1);

      if (checkError) throw checkError;

      if (existing && existing.length > 0) {
        return {
          success: false,
          error: 'You already have an active or pending venue application.',
          alreadyExists: true,
          status: existing[0].status,
        };
      }

      const { data: userData } = await supabase.auth.getUser();
      const userEmail = data.applicantEmail || userData.user?.email || '';

      const selectedSports =
        data.sports && data.sports.length > 0
          ? data.sports
          : data.sport
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);

      const normalizedConfigs: Record<string, SportConfig> = {};
      selectedSports.forEach((s) => {
        const existingCfg = data.sportConfigs?.[s];
        normalizedConfigs[s] = {
          total_courts: Number(existingCfg?.total_courts ?? data.totalCourts ?? 4),
          price_per_hour: Number(existingCfg?.price_per_hour ?? data.price ?? 350),
          operating_hours: existingCfg?.operating_hours || {
            open_time: '08:00',
            close_time: '22:00',
            slot_duration_minutes: 60,
          },
        };
      });

      const totalCourtsSum =
        Object.values(normalizedConfigs).reduce(
          (sum, cfg) => sum + Number(cfg.total_courts || 0),
          0
        ) || Number(data.totalCourts);

      const prices = Object.values(normalizedConfigs)
        .map((cfg) => Number(cfg.price_per_hour || 0))
        .filter((p) => p > 0);
      const basePrice =
        prices.length > 0 ? Math.min(...prices) : Number(data.price);

      const { data: result, error } = await supabase
        .from('venue_applications')
        .insert([
          {
            user_id: userId,
            applicant_email: userEmail,
            name: data.name,
            sport: selectedSports.join(', '),
            sports: selectedSports,
            sport_configs: normalizedConfigs,
            area: data.area,
            address: data.address,
            total_courts: totalCourtsSum,
            price: basePrice,
            description: data.description || '',
            status: 'pending',
          },
        ])
        .select();

      if (error) {
        if (error.code === '23505') {
          return {
            success: false,
            error: 'You already have an active or pending venue application.',
            alreadyExists: true,
          };
        }
        throw error;
      }

      return { success: true, data: result };
    } catch (error: any) {
      console.error('submitVenueApplication Error:', error);
      return { success: false, error: error.message };
    }
  },

  // 1. Register standalone Coach Profile on Motion (goes to Motion HQ Control Center for approval)
  async submitCoachApplication(userId: string, data: CoachApplicationData) {
    try {
      const { data: existing, error: checkError } = await supabase
        .from('coach_venue_affiliations')
        .select('id, status')
        .eq('coach_user_id', userId)
        .is('venue_id', null)
        .in('status', ['pending', 'pending_motion_approval', 'approved'])
        .limit(1);

      if (checkError) throw checkError;

      if (existing && existing.length > 0) {
        return {
          success: false,
          error:
            existing[0].status === 'approved'
              ? 'You already have an approved coach profile on Motion.'
              : 'Your coach application is already under review by Motion HQ.',
          alreadyExists: true,
          status: existing[0].status,
        };
      }

      await supabase
        .from('coach_venue_affiliations')
        .delete()
        .eq('coach_user_id', userId)
        .is('venue_id', null)
        .eq('status', 'rejected');

      const { data: result, error } = await supabase
        .from('coach_venue_affiliations')
        .insert([
          {
            coach_user_id: userId,
            coach_name: data.coachName,
            coach_email: data.coachEmail.trim().toLowerCase(),
            sport: data.sport,
            hourly_rate: 0,
            bio: data.whyHireYou.trim(),
            coaching_experiences: data.experiences || [],
            employment_type: 'coach',
            venue_id: null,
            initiated_by: 'coach',
            status: 'pending_motion_approval',
          },
        ])
        .select(AFFILIATION_COLUMNS);

      if (error) {
        if (error.code === '23505') {
          return {
            success: false,
            error: 'Your coach application is already under review.',
            alreadyExists: true,
          };
        }
        throw error;
      }

      return { success: true, data: result };
    } catch (error: any) {
      console.error('submitCoachApplication Error:', error);
      return { success: false, error: error.message };
    }
  },

  async getStandaloneCoachProfile(
    userId: string
  ): Promise<CoachVenueAffiliation | null> {
    try {
      const { data, error } = await supabase
        .from('coach_venue_affiliations')
        .select(AFFILIATION_COLUMNS)
        .eq('coach_user_id', userId)
        .is('venue_id', null)
        .limit(1)
        .maybeSingle();

      if (error || !data) return null;
      return data as CoachVenueAffiliation;
    } catch {
      return null;
    }
  },

  async updateCoachProfile(
    userId: string,
    updates: {
      coachName: string;
      sport: string;
      whyHireYou: string;
      experiences: CoachingExperienceItem[];
    }
  ) {
    try {
      const { data, error } = await supabase
        .from('coach_venue_affiliations')
        .update({
          coach_name: updates.coachName,
          sport: updates.sport,
          bio: updates.whyHireYou.trim(),
          coaching_experiences: updates.experiences || [],
        })
        .eq('coach_user_id', userId)
        .is('venue_id', null)
        .select(AFFILIATION_COLUMNS);

      if (error) throw error;

      // Keep affiliated venue rows' bio & experiences in sync while preserving venue-assigned sport
      await supabase
        .from('coach_venue_affiliations')
        .update({
          coach_name: updates.coachName,
          bio: updates.whyHireYou.trim(),
          coaching_experiences: updates.experiences || [],
        })
        .eq('coach_user_id', userId)
        .not('venue_id', 'is', null);

      return {
        success: true,
        data: data?.[0] as CoachVenueAffiliation | undefined,
      };
    } catch (error: any) {
      console.error('updateCoachProfile Error:', error);
      return { success: false, error: error.message };
    }
  },

  // Search certified coaches on Motion by User ID, username/display_name, or full name
  async searchRegisteredCoaches(query: string): Promise<CoachSearchResult[]> {
    try {
      const { data: coachRows, error } = await supabase
        .from('coach_venue_affiliations')
        .select(AFFILIATION_COLUMNS)
        .is('venue_id', null)
        .eq('status', 'approved')
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (!coachRows || coachRows.length === 0) return [];

      const userIds = Array.from(
        new Set(coachRows.map((c: any) => c.coach_user_id).filter(Boolean))
      );

      let profileMap = new Map<string, any>();
      if (userIds.length > 0) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, display_name, full_name, avatar_url, bio')
          .in('id', userIds);

        (profileRows || []).forEach((p: any) => {
          profileMap.set(p.id, p);
        });
      }

      const enriched: CoachSearchResult[] = coachRows
        .filter((c: any) => Boolean(c.coach_user_id))
        .map((c: any) => {
          const prof = profileMap.get(c.coach_user_id);
          const displayName =
            prof?.display_name ||
            c.coach_name ||
            'Coach';
          const fullName = prof?.full_name || c.coach_name || displayName;

          return {
            coach_user_id: String(c.coach_user_id),
            coach_name: c.coach_name || fullName,
            display_name: displayName,
            full_name: fullName,
            avatar_url: prof?.avatar_url || '',
            primary_sport: c.sport || 'Badminton',
            bio: c.bio || prof?.bio || '',
          };
        });

      const q = query.trim().toLowerCase();
      if (!q) return enriched.slice(0, 12);

      return enriched.filter((item) => {
        const haystack = [
          item.coach_user_id,
          item.display_name,
          item.full_name,
          item.coach_name,
          item.primary_sport,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
    } catch (error) {
      console.error('searchRegisteredCoaches Error:', error);
      return [];
    }
  },

  // 2. Coach applies to affiliate with a specific venue
  async applyCoachToVenue(
    userId: string,
    venue: { id: string; name: string },
    profile?: {
      coachName?: string;
      coachEmail?: string;
      sport?: string;
      bio?: string;
    }
  ) {
    try {
      const { data: baseProfile } = await supabase
        .from('coach_venue_affiliations')
        .select(AFFILIATION_COLUMNS)
        .eq('coach_user_id', userId)
        .is('venue_id', null)
        .maybeSingle();

      const { data: existingPair } = await supabase
        .from('coach_venue_affiliations')
        .select('id, status')
        .eq('coach_user_id', userId)
        .eq('venue_id', venue.id)
        .in('status', ['pending_venue_approval', 'pending_coach_approval', 'approved'])
        .maybeSingle();

      if (existingPair) {
        return {
          success: false,
          error:
            existingPair.status === 'approved'
              ? `You are already affiliated with ${venue.name}.`
              : existingPair.status === 'pending_coach_approval'
              ? `${venue.name} has already invited you — accept their invite in your Dashboard.`
              : `You already have a pending request with ${venue.name}.`,
        };
      }

      const { data, error } = await supabase
        .from('coach_venue_affiliations')
        .insert([
          {
            coach_user_id: userId,
            coach_name: baseProfile?.coach_name || profile?.coachName || 'Coach',
            coach_email: (
              profile?.coachEmail || ''
            )
              .trim()
              .toLowerCase(),
            sport: profile?.sport || baseProfile?.sport || 'Badminton',
            hourly_rate: Number(baseProfile?.hourly_rate ?? 0),
            bio: baseProfile?.bio || profile?.bio || '',
            coaching_experiences: baseProfile?.coaching_experiences || [],
            employment_type: 'venue_affiliated',
            venue_id: venue.id,
            venue_name: venue.name,
            initiated_by: 'coach',
            status: 'pending_venue_approval',
          },
        ])
        .select(AFFILIATION_COLUMNS);

      if (error) throw error;
      return { success: true, data };
    } catch (error: any) {
      console.error('applyCoachToVenue Error:', error);
      return { success: false, error: error.message };
    }
  },

  // 3. Venue owner sends an affiliation invite to a registered coach by User ID (with venue sport assignment)
  async inviteCoachToVenueByUserId(
    venue: { id: string; name: string },
    coachInput: {
      coachUserId: string;
      sport: string;
    }
  ) {
    try {
      const targetUserId = coachInput.coachUserId.trim();
      if (!targetUserId || !UUID_REGEX.test(targetUserId)) {
        return {
          success: false,
          error: 'Please select a valid coach from the search list or enter a valid User ID.',
        };
      }

      // Check for existing active/pending affiliation at this venue
      const { data: dup } = await supabase
        .from('coach_venue_affiliations')
        .select('id, status')
        .eq('venue_id', venue.id)
        .eq('coach_user_id', targetUserId)
        .in('status', ['pending_venue_approval', 'pending_coach_approval', 'approved'])
        .maybeSingle();

      if (dup) {
        return {
          success: false,
          error:
            dup.status === 'approved'
              ? 'This coach is already affiliated with your venue.'
              : dup.status === 'pending_coach_approval'
              ? 'An affiliation invite has already been sent to this coach.'
              : 'This coach has already applied to your venue — approve their request below.',
        };
      }

      // Verify the user is an approved certified coach on Motion
      const [{ data: existingCoach }, { data: profileRow }] = await Promise.all([
        supabase
          .from('coach_venue_affiliations')
          .select(AFFILIATION_COLUMNS)
          .eq('coach_user_id', targetUserId)
          .is('venue_id', null)
          .eq('status', 'approved')
          .maybeSingle(),
        supabase
          .from('profiles')
          .select('display_name, full_name')
          .eq('id', targetUserId)
          .maybeSingle(),
      ]);

      if (!existingCoach) {
        return {
          success: false,
          error: 'No certified coach found with that User ID on Motion.',
        };
      }

      const resolvedName =
        profileRow?.display_name ||
        existingCoach.coach_name ||
        profileRow?.full_name ||
        'Coach';
      const assignedSport = coachInput.sport || existingCoach.sport || 'Badminton';

      const { data, error } = await supabase
        .from('coach_venue_affiliations')
        .insert([
          {
            coach_user_id: targetUserId,
            coach_name: resolvedName,
            coach_email: '', // the database fills this in; venues can't read it
            sport: assignedSport,
            hourly_rate: Number(existingCoach.hourly_rate ?? 0),
            bio: existingCoach.bio || '',
            coaching_experiences: existingCoach.coaching_experiences || [],
            employment_type: 'venue_affiliated',
            venue_id: venue.id,
            venue_name: venue.name,
            initiated_by: 'venue',
            status: 'pending_coach_approval',
          },
        ])
        .select(AFFILIATION_COLUMNS);

      if (error) throw error;

      // Queue email notification for when email service is connected
      await this.notifyCoachAffiliationEvent({
        event: 'venue_invited_coach',
        coachUserId: targetUserId,
        coachName: resolvedName,
        venueName: venue.name,
        sport: assignedSport,
      });

      return { success: true, data };
    } catch (error: any) {
      console.error('inviteCoachToVenueByUserId Error:', error);
      return { success: false, error: error.message };
    }
  },

  // Get all coach affiliations & requests for a specific venue (enriched with latest profile usernames)
  async getVenueCoachAffiliations(venueId: string): Promise<CoachVenueAffiliation[]> {
    try {
      const { data, error } = await supabase
        .from('coach_venue_affiliations')
        .select(AFFILIATION_COLUMNS)
        .eq('venue_id', venueId)
        .neq('status', 'rejected')
        .order('created_at', { ascending: false });

      if (error) throw error;
      const rows = (data || []) as CoachVenueAffiliation[];

      const userIds = Array.from(
        new Set(rows.map((r) => r.coach_user_id).filter(Boolean) as string[])
      );
      if (userIds.length === 0) return rows;

      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, display_name, full_name')
        .in('id', userIds);

      const profileMap = new Map<string, any>();
      (profiles || []).forEach((p: any) => profileMap.set(p.id, p));

      return rows.map((row) => {
        const prof = row.coach_user_id ? profileMap.get(row.coach_user_id) : null;
        return {
          ...row,
          coach_name:
            prof?.display_name || row.coach_name || prof?.full_name || 'Coach',
        };
      });
    } catch (error) {
      console.error('getVenueCoachAffiliations Error:', error);
      return [];
    }
  },

  // Get base profile + venue affiliations & incoming invites for a coach
  async getCoachAffiliations(userId: string): Promise<CoachVenueAffiliation[]> {
    try {
      const { data, error } = await supabase
        .from('coach_venue_affiliations')
        .select(AFFILIATION_COLUMNS)
        .eq('coach_user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data || []) as CoachVenueAffiliation[];
    } catch (error) {
      console.error('getCoachAffiliations Error:', error);
      return [];
    }
  },

  async respondToCoachAffiliation(
    affiliationId: string,
    status: 'approved' | 'rejected',
    coachUserId?: string
  ) {
    try {
      const { data: existingRow } = await supabase
        .from('coach_venue_affiliations')
        .select(AFFILIATION_COLUMNS)
        .eq('id', affiliationId)
        .maybeSingle();

      const updates: Record<string, any> = { status };
      if (coachUserId) {
        updates.coach_user_id = coachUserId;
      }

      const { data: updatedRows, error } = await supabase
        .from('coach_venue_affiliations')
        .update(updates)
        .eq('id', affiliationId)
        .select('id, status');

      if (error) throw error;

      if (!updatedRows || updatedRows.length === 0) {
        return {
          success: false,
          error:
            'Permission denied by database policy (0 rows updated). Please check your coach_venue_affiliations UPDATE RLS policy.',
        };
      }

      // Queue email notification when a venue approves a coach's application
      if (
        status === 'approved' &&
        existingRow &&
        existingRow.initiated_by === 'coach'
      ) {
        await this.notifyCoachAffiliationEvent({
          event: 'venue_approved_coach',
          coachUserId: existingRow.coach_user_id,
          coachName: existingRow.coach_name,
          venueName: existingRow.venue_name || 'Partner Venue',
          sport: existingRow.sport || 'Badminton',
        });
      }

      return { success: true };
    } catch (error: any) {
      console.error('respondToCoachAffiliation Error:', error);
      return { success: false, error: error.message };
    }
  },

  async removeCoachAffiliation(affiliationId: string) {
    try {
      const { error } = await supabase
        .from('coach_venue_affiliations')
        .delete()
        .eq('id', affiliationId);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('removeCoachAffiliation Error:', error);
      return { success: false, error: error.message };
    }
  },

  async getPendingCoachApplications(): Promise<CoachVenueAffiliation[]> {
    try {
      const { data, error } = await supabase
        .from('coach_venue_affiliations')
        .select(AFFILIATION_COLUMNS)
        .is('venue_id', null)
        .in('status', ['pending', 'pending_motion_approval'])
        .order('created_at', { ascending: false });

      if (error) throw error;
      return await withCoachEmails((data || []) as CoachVenueAffiliation[]);
    } catch (error) {
      console.error('getPendingCoachApplications Error:', error);
      return [];
    }
  },

  async getActiveCoaches(): Promise<CoachVenueAffiliation[]> {
    try {
      const { data, error } = await supabase
        .from('coach_venue_affiliations')
        .select(AFFILIATION_COLUMNS)
        .is('venue_id', null)
        .eq('status', 'approved')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return await withCoachEmails((data || []) as CoachVenueAffiliation[]);
    } catch (error) {
      console.error('getActiveCoaches Error:', error);
      return [];
    }
  },

  async approveCoachApplication(applicationId: string) {
    try {
      const { data, error } = await supabase
        .from('coach_venue_affiliations')
        .update({ status: 'approved' })
        .eq('id', applicationId)
        .select(AFFILIATION_COLUMNS);

      if (error) throw error;
      return { success: true, data };
    } catch (error: any) {
      console.error('approveCoachApplication Error:', error);
      return { success: false, error: error.message };
    }
  },

  async rejectCoachApplication(applicationId: string) {
    try {
      const { data, error } = await supabase
        .from('coach_venue_affiliations')
        .update({ status: 'rejected' })
        .eq('id', applicationId)
        .select(AFFILIATION_COLUMNS);

      if (error) throw error;
      return { success: true, data };
    } catch (error: any) {
      console.error('rejectCoachApplication Error:', error);
      return { success: false, error: error.message };
    }
  },

  async deleteCoachProfileAndAffiliations(coachUserId: string | null, fallbackId: string) {
    try {
      if (coachUserId) {
        const { error } = await supabase
          .from('coach_venue_affiliations')
          .delete()
          .eq('coach_user_id', coachUserId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('coach_venue_affiliations')
          .delete()
          .eq('id', fallbackId);
        if (error) throw error;
      }
      return { success: true };
    } catch (error: any) {
      console.error('deleteCoachProfileAndAffiliations Error:', error);
      return { success: false, error: error.message };
    }
  },

  async getPendingVenueApplications() {
    try {
      const { data, error } = await supabase
        .from('venue_applications')
        .select('*')
        .in('status', ['pending', 'pending_motion_approval'])
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('getPendingVenueApplications error:', error);
      return [];
    }
  },

  async approveVenueApplication(applicationId: string) {
    try {
      const { data: appRow } = await supabase
        .from('venue_applications')
        .select('*')
        .eq('id', applicationId)
        .maybeSingle();

      const { data, error } = await supabase.rpc('approve_venue_application', {
        p_application_id: applicationId,
      });

      if (error) throw error;

      if (appRow) {
        const parsedSports: string[] =
          Array.isArray(appRow.sports) && appRow.sports.length > 0
            ? appRow.sports
            : String(appRow.sport || '')
                .split(',')
                .map((s: string) => s.trim())
                .filter(Boolean);

        const defaultConfigs: Record<string, SportConfig> = {};
        parsedSports.forEach((s: string) => {
          defaultConfigs[s] = appRow.sport_configs?.[s] || {
            total_courts: Number(appRow.total_courts || 4),
            price_per_hour: Number(appRow.price || 350),
            operating_hours: {
              open_time: '08:00',
              close_time: '22:00',
              slot_duration_minutes: 60,
            },
          };
        });

        const newVenueId =
          typeof data === 'string'
            ? data
            : data?.venue_id || data?.id || null;

        if (newVenueId) {
          await supabase
            .from('venues')
            .update({
              sport: parsedSports.join(', '),
              sports: parsedSports,
              sport_configs: defaultConfigs,
            })
            .eq('id', newVenueId);
        } else if (appRow.user_id && appRow.name) {
          await supabase
            .from('venues')
            .update({
              sport: parsedSports.join(', '),
              sports: parsedSports,
              sport_configs: defaultConfigs,
            })
            .eq('name', appRow.name)
            .or(`user_id.eq.${appRow.user_id},owner_id.eq.${appRow.user_id}`);
        }
      }

      return { success: true, data };
    } catch (error: any) {
      console.error('approveVenueApplication Error:', error);
      return { success: false, error: error.message };
    }
  },

  async rejectVenueApplication(applicationId: string) {
    try {
      const { data, error } = await supabase
        .from('venue_applications')
        .update({ status: 'rejected' })
        .eq('id', applicationId)
        .select();

      if (error) throw error;
      return { success: true, data };
    } catch (error: any) {
      console.error('rejectVenueApplication Error:', error);
      return { success: false, error: error.message };
    }
  },

  async deleteVenueApplication(applicationId: string) {
    try {
      const { error } = await supabase
        .from('venue_applications')
        .delete()
        .eq('id', applicationId);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('deleteVenueApplication Error:', error);
      return { success: false, error: error.message };
    }
  },

  async getAllVenues() {
    try {
      const { data, error } = await supabase
        .from('venues')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error: any) {
      console.error('getAllVenues Error:', error);
      return [];
    }
  },

  async getVenueById(venueId: string) {
    try {
      const { data, error } = await supabase
        .from('venues')
        .select('*')
        .eq('id', venueId)
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error: any) {
      console.error('getVenueById Error:', error);
      return { success: false, error: error.message };
    }
  },

  async deleteVenueAndResetUser(venueId: string, ownerId?: string) {
    try {
      const { data, error } = await supabase.rpc('delete_venue_and_reset_user', {
        p_venue_id: venueId,
        p_owner_id: ownerId || null,
      });

      if (error) throw error;

      if (data && data.success === false) {
        throw new Error(data.error || 'Failed to delete venue');
      }

      return { success: true };
    } catch (error: any) {
      console.error('deleteVenueAndResetUser Error:', error);
      return { success: false, error: error.message };
    }
  },

  async updateVenueMatrix(venueId: string, matrixData: MatrixData) {
    try {
      const priceValue = matrixData.price_per_hour ?? matrixData.price;

      const payload: Record<string, any> = {
        total_courts: Number(matrixData.total_courts),
        operating_hours: matrixData.operating_hours,
        updated_at: new Date().toISOString(),
      };

      if (matrixData.sports !== undefined) {
        payload.sports = matrixData.sports;
        if (matrixData.sports.length > 0) {
          payload.sport = matrixData.sports.join(', ');
        }
      }

      if (matrixData.sport_configs !== undefined) {
        payload.sport_configs = matrixData.sport_configs;
      }

      if (priceValue !== undefined) {
        payload.price_per_hour = Number(priceValue);
        payload.price = Number(priceValue);
      }

      const { data, error } = await supabase
        .from('venues')
        .update(payload)
        .eq('id', venueId)
        .select();

      if (error) throw error;
      return { success: true, data };
    } catch (error: any) {
      console.error('updateVenueMatrix Error:', error);
      return { success: false, error: error.message };
    }
  },

  async updateVenueDetails(venueId: string, updates: Record<string, any>) {
    try {
      const { data, error } = await supabase
        .from('venues')
        .update({
          ...updates,
          updated_at: new Date().toISOString(),
        })
        .eq('id', venueId)
        .select();

      if (error) throw error;
      return { success: true, data };
    } catch (error: any) {
      console.error('updateVenueDetails Error:', error);
      return { success: false, error: error.message };
    }
  },
};