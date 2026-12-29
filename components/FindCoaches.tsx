'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  Briefcase,
  Building2,
  Check,
  Copy,
  MapPin,
  Pencil,
  Search,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { SPORTS_LIST, money } from '@/lib/constants';
import type { Venue } from '@/lib/data';
import { useLanguage } from '@/components/LanguageProvider';
import MotionSelect from '@/components/MotionSelect';

export type CoachingExperienceItem = {
  id?: string;
  company?: string;
  venue?: string;
  role?: string;
  title?: string;
  start_date?: string;
  startDate?: string;
  end_date?: string;
  endDate?: string;
  is_current?: boolean;
  isCurrent?: boolean;
  description?: string;
};

export type CoachListing = {
  id: string;
  userId?: string | null;
  name: string;
  nickname?: string;
  avatarUrl?: string | null;
  sport: string;
  hourlyRate?: number | null;
  levelsTaught: string[];
  specialties: string[];
  areas: string[];
  courts: string[];
  whyHireYou?: string;
  experience?: string;
  experiences: CoachingExperienceItem[];
  bio?: string;
};

const LEVEL_OPTIONS = ['All', 'Beginner', 'Intermediate', 'Competitive'] as const;

const SPECIALTY_OPTIONS = [
  'All Specialties',
  'Footwork & Agility',
  'Match Strategy',
  'Singles',
  'Doubles',
  'Serve & Return',
  'Junior Development',
  'Fitness & Conditioning',
];

const DEFAULT_AREAS = [
  'Anywhere in Bangkok',
  'Phaya Thai',
  'Sukhumvit',
  'Chatuchak',
  'Rama 9',
  'Bang Na',
  'Thong Lo',
  'Salaya',
];

const normalizeStringArray = (raw: unknown): string[] => {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((x) => String(x || '').trim()).filter(Boolean);
      }
    } catch {
      return raw
        .split(/[,/|]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
};

const normalizeExperiences = (raw: unknown): CoachingExperienceItem[] => {
  if (Array.isArray(raw)) {
    return raw.filter((item) => item && typeof item === 'object');
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((item) => item && typeof item === 'object');
      }
    } catch {
      return [];
    }
  }
  return [];
};

export type CoachBannerStyle = 'court-green' | 'ocean-teal';

export const COACH_BANNER_GRADIENTS: Record<CoachBannerStyle, string> = {
  'court-green': 'bg-gradient-to-br from-[#2d380c] via-[#1c2309] to-[#0e1107]',
  'ocean-teal': 'bg-gradient-to-br from-[#0e4246] via-[#0c2b30] to-[#081214]',
};

export function getCoachBannerStorageKey(userId: string) {
  return `motion_coach_banner_${userId}`;
}

export function getStoredCoachBanner(userId?: string | null): {
  bannerStyle: CoachBannerStyle;
  bannerUrl: string;
} {
  if (!userId || typeof window === 'undefined') {
    return { bannerStyle: 'court-green', bannerUrl: '' };
  }
  try {
    const raw = window.localStorage.getItem(getCoachBannerStorageKey(userId));
    if (!raw) return { bannerStyle: 'court-green', bannerUrl: '' };
    const parsed = JSON.parse(raw);
    return {
      bannerStyle:
        parsed?.bannerStyle === 'ocean-teal' ? 'ocean-teal' : 'court-green',
      bannerUrl: typeof parsed?.bannerUrl === 'string' ? parsed.bannerUrl : '',
    };
  } catch {
    return { bannerStyle: 'court-green', bannerUrl: '' };
  }
}

const getCoachInitials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

export function CoachProfileModal({
  coach,
  bannerStyle = 'court-green',
  bannerUrl,
  onClose,
  onEdit,
  editLabel,
}: {
  coach: CoachListing;
  bannerStyle?: CoachBannerStyle;
  bannerUrl?: string | null;
  onClose: () => void;
  onEdit?: () => void;
  editLabel?: string;
}) {
  const { t, tData } = useLanguage();
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleCopyCoachId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const gradientClass =
    COACH_BANNER_GRADIENTS[bannerStyle] || COACH_BANNER_GRADIENTS['court-green'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={coach.name}
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[28px] bg-white dark:bg-[#16171A] shadow-2xl border border-black/10 dark:border-white/10"
      >
        {/* BANNER HEADER */}
        <div
          className={`relative h-36 w-full overflow-hidden ${
            bannerUrl ? 'bg-[#0B0B0C]' : gradientClass
          }`}
        >
          {bannerUrl && (
            <>
              <img
                src={bannerUrl}
                alt={coach.name}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/20 to-black/50" />
            </>
          )}

          <div className="absolute left-6 top-5">
            <span className="block h-1 w-6 rounded-full bg-[#d8ff3e]" />
            <p className="mt-2 text-[10px] font-black uppercase tracking-[.16em] text-white/95">
              {t('MOTION COACHING / BANGKOK')}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close')}
            className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-[#0B0B0C]/75 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#0B0B0C]"
          >
            {t('Close')} <X size={14} />
          </button>
        </div>

        {/* BODY */}
        <div className="px-6 pb-7">
          {/* AVATAR + NAME + RATE */}
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 -mt-10">
            <div className="flex items-end gap-4 min-w-0">
              <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white dark:border-[#16171A] bg-[#101310] dark:bg-[#d8ff3e] text-xl font-black text-[#d8ff3e] dark:text-[#101310] shadow-md">
                {coach.avatarUrl ? (
                  <img
                    src={coach.avatarUrl}
                    alt={coach.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getCoachInitials(coach.name) || <UserCheck size={32} />
                )}
              </div>

              <div className="pt-10 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
                    {coach.name}
                  </h2>
                  {coach.nickname && (
                    <span className="rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-2.5 py-0.5 text-xs font-black text-[#5d7112] dark:text-[#d8ff3e]">
                      &ldquo;{coach.nickname}&rdquo;
                    </span>
                  )}
                </div>
                <p className="text-xs font-bold text-black/55 dark:text-[#F7F8F4]/60">
                  {t('{sport} Coach', { sport: tData(coach.sport) })}
                </p>
              </div>
            </div>

            <div className="pt-12 text-right">
              {coach.hourlyRate !== null && (
                <p className="text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
                  {t('{price}/hr', { price: money(coach.hourlyRate) })}
                </p>
              )}
              <p className="text-[11px] font-semibold text-black/50 dark:text-[#F7F8F4]/55">
                {coach.areas[0] || t('Bangkok')}
              </p>
            </div>
          </div>

          {/* PILL TAGS ROW */}
          <div className="mt-4 flex flex-wrap gap-2">
            {coach.levelsTaught.map((lvl) => (
              <span
                key={`lvl-${lvl}`}
                className="rounded-lg border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-1 text-xs font-bold text-[#101310] dark:text-[#F7F8F4]"
              >
                {tData(lvl)}
              </span>
            ))}
            {coach.areas.slice(0, 2).map((area) => (
              <span
                key={`area-${area}`}
                className="rounded-lg border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-1 text-xs font-bold text-[#101310] dark:text-[#F7F8F4]"
              >
                {tData(area)}
              </span>
            ))}
            {coach.specialties.map((spec) => (
              <span
                key={`spec-${spec}`}
                className="rounded-lg bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-3 py-1 text-xs font-black text-[#5d7112] dark:text-[#d8ff3e]"
              >
                {tData(spec)}
              </span>
            ))}
          </div>

          {/* COPYABLE ID PILL */}
          <div className="mt-4 inline-flex max-w-full items-center gap-2 rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-1.5 text-xs">
            <span className="font-black text-black/45 dark:text-[#F7F8F4]/50">
              ID
            </span>
            <span className="truncate font-mono text-[11px] text-black/75 dark:text-[#F7F8F4]/80">
              {coach.userId || coach.id}
            </span>
            <button
              type="button"
              onClick={() => handleCopyCoachId(coach.userId || coach.id)}
              className="inline-flex shrink-0 items-center gap-1 font-bold text-[#5d7112] dark:text-[#d8ff3e] hover:opacity-80"
            >
              {copiedId ? (
                <>
                  <Check size={13} /> {t('Copied')}
                </>
              ) : (
                <>
                  <Copy size={13} /> {t('Copy')}
                </>
              )}
            </button>
          </div>

          {/* WHY TRAIN WITH ME */}
          <div className="mt-5 rounded-2xl border border-black/5 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-4">
            <p className="text-[10px] font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/55">
              {t('Why train with me?')}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#101310]/85 dark:text-[#F7F8F4]/85 whitespace-pre-line">
              {coach.whyHireYou || coach.bio || t('No bio added yet.')}
            </p>
          </div>

          {/* COACHING EXPERIENCE TIMELINE */}
          {(coach.experiences.length > 0 || coach.experience) && (
            <div className="mt-5">
              <div className="mb-2.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/55">
                <Briefcase size={13} />
                {t('Coaching Experience')}
              </div>

              {coach.experiences.length > 0 ? (
                <div className="space-y-2.5">
                  {coach.experiences.map((exp, idx) => {
                    const company = exp.company || exp.venue || (exp as any).organization || '';
                    const role = exp.role || exp.title || '';
                    const start = exp.startDate || exp.start_date || '';
                    const isCurrent = Boolean(exp.isCurrent || exp.is_current);
                    const end = isCurrent
                      ? t('Present')
                      : exp.endDate || exp.end_date || '';

                    return (
                      <div
                        key={exp.id || idx}
                        className="rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4]/70 dark:bg-[#0B0B0C]/60 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-black text-[#101310] dark:text-[#F7F8F4]">
                            {role || company || t('Coach')}
                          </p>
                          {(start || end) && (
                            <span className="text-[11px] font-bold text-black/50 dark:text-[#F7F8F4]/55">
                              {start}
                              {start && end ? ' – ' : ''}
                              {end}
                            </span>
                          )}
                        </div>
                        {role && company && (
                          <p className="mt-0.5 text-xs font-bold text-black/60 dark:text-[#F7F8F4]/65">
                            {company}
                          </p>
                        )}
                        {exp.description && (
                          <p className="mt-1.5 text-xs leading-relaxed text-black/70 dark:text-[#F7F8F4]/75">
                            {exp.description}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4]/70 dark:bg-[#0B0B0C]/60 p-3.5 text-xs text-black/75 dark:text-[#F7F8F4]/80">
                  {coach.experience}
                </p>
              )}
            </div>
          )}

          {/* AFFILIATED COURTS */}
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[10px] font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/55">
                {t('Affiliated Partner Venues')}
              </p>
              <span className="rounded-full bg-[#f7f8f4] dark:bg-[#0B0B0C] px-2.5 py-0.5 text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/65">
                {coach.courts.length}
              </span>
            </div>

            {coach.courts.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {coach.courts.map((court) => (
                  <span
                    key={court}
                    className="inline-flex items-center gap-1.5 rounded-full border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-1.5 text-xs font-bold text-[#101310] dark:text-[#F7F8F4]"
                  >
                    <Building2 size={13} className="text-[#81971d] dark:text-[#d8ff3e]" />
                    {court}
                  </span>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/15 p-4 text-center text-xs font-semibold text-black/45 dark:text-[#F7F8F4]/50">
                {t('No affiliated partner venues listed yet.')}
              </div>
            )}
          </div>

          {/* FOOTER */}
          <div className="mt-6 flex items-center justify-between border-t border-black/10 dark:border-white/10 pt-4">
            <span className="text-xs font-semibold text-black/45 dark:text-[#F7F8F4]/50">
              {t('Certified Motion coach')}
            </span>
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-4 py-2 text-xs font-black text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/10"
              >
                <Pencil size={13} /> {editLabel || t('Edit as coach')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CoachDirectoryView({
  venues,
  onBack,
  onApplyCoachOpen: _onApplyCoachOpen,
  canEditCoachProfile = false,
  onEditCoachProfile,
  currentUserId,
}: {
  venues: Venue[];
  onBack: () => void;
  onApplyCoachOpen?: () => void;
  canEditCoachProfile?: boolean;
  onEditCoachProfile?: () => void;
  currentUserId?: string | null;
}) {
  const { t, tData } = useLanguage();
  const [coaches, setCoaches] = useState<CoachListing[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedCoach, setSelectedCoach] = useState<CoachListing | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSport, setSelectedSport] = useState<string>('All sports');
  const [selectedLevel, setSelectedLevel] = useState<string>('All');
  const [selectedArea, setSelectedArea] = useState<string>('Anywhere in Bangkok');
  const [selectedSpecialty, setSelectedSpecialty] =
    useState<string>('All Specialties');

  useEffect(() => {
    let cancelled = false;

    const loadApprovedCoaches = async () => {
      setLoading(true);
      try {
        const [
          { data: coachRows, error: coachesErr },
          { data: affiliations, error: affErr },
          { data: profiles, error: profErr },
        ] = await Promise.all([
          supabase.from('coaches').select('*'),
          supabase
            .from('coach_venue_affiliations')
            .select('*')
            .eq('status', 'approved'),
          supabase.from('profiles').select('*'),
        ]);

        if (coachesErr) {
          console.error('Error fetching public.coaches:', coachesErr);
        }
        if (affErr) {
          console.warn('coach_venue_affiliations lookup skipped:', affErr.message);
        }
        if (profErr) {
          console.warn('profiles lookup skipped:', profErr.message);
        }

        if (cancelled) return;

        const activeCoachRows = (coachRows || []).filter((row: any) => {
          if (!row.status) return true;
          return ['approved', 'active', 'verified'].includes(
            String(row.status).toLowerCase()
          );
        });

        const venueById = new Map<string, Venue>();
        venues.forEach((v) => venueById.set(String(v.id), v));

        const profileByUserId = new Map<string, any>();
        (profiles || []).forEach((p: any) => {
          if (p.id) profileByUserId.set(String(p.id), p);
          if (p.user_id) profileByUserId.set(String(p.user_id), p);
        });

        const affiliationsByCoachKey = new Map<string, any[]>();
        (affiliations || []).forEach((aff: any) => {
          const keys = [
            aff.coach_user_id ? `uid:${aff.coach_user_id}` : '',
            aff.coach_email
              ? `email:${String(aff.coach_email).trim().toLowerCase()}`
              : '',
          ].filter(Boolean);

          keys.forEach((k) => {
            const list = affiliationsByCoachKey.get(k) || [];
            list.push(aff);
            affiliationsByCoachKey.set(k, list);
          });
        });

        const mapped: CoachListing[] = activeCoachRows.map((row: any) => {
          const userId = String(row.user_id || row.id || '').trim();
          const rawEmail = String(row.email || row.coach_email || '').trim();
          const emailKey = rawEmail ? `email:${rawEmail.toLowerCase()}` : '';

          const prof = userId ? profileByUserId.get(userId) : null;
          const matchedAffs = [
            ...(userId ? affiliationsByCoachKey.get(`uid:${userId}`) || [] : []),
            ...(emailKey ? affiliationsByCoachKey.get(emailKey) || [] : []),
          ];

          const uniqueVenueIds = new Set<string>();
          const courtNames: string[] = [];
          const areaNames = new Set<string>();

          // Include synced affiliated_venues JSONB from public.coaches
          if (Array.isArray(row.affiliated_venues)) {
            row.affiliated_venues.forEach((av: any) => {
              const vid = av?.venue_id ? String(av.venue_id) : '';
              const vName = av?.venue_name ? String(av.venue_name).trim() : '';
              const vArea = av?.area ? String(av.area).trim() : '';
              if (vid && !uniqueVenueIds.has(vid)) {
                uniqueVenueIds.add(vid);
                const matchedVenue = venueById.get(vid);
                if (matchedVenue?.name) courtNames.push(matchedVenue.name);
                else if (vName) courtNames.push(vName);
                if (matchedVenue?.area) areaNames.add(matchedVenue.area);
                else if (vArea) areaNames.add(vArea);
              } else if (vName && !courtNames.includes(vName)) {
                courtNames.push(vName);
                if (vArea) areaNames.add(vArea);
              }
            });
          }

          matchedAffs.forEach((aff) => {
            const vid = aff.venue_id ? String(aff.venue_id) : '';
            if (vid && !uniqueVenueIds.has(vid)) {
              uniqueVenueIds.add(vid);
              const matchedVenue = venueById.get(vid);
              const vName = matchedVenue?.name || aff.venue_name;
              if (vName && !courtNames.includes(vName)) courtNames.push(vName);
              if (matchedVenue?.area) areaNames.add(matchedVenue.area);
            } else if (!vid && aff.venue_name && !courtNames.includes(aff.venue_name)) {
              courtNames.push(aff.venue_name);
            }
          });

          const extraCourts = normalizeStringArray(
            row.courts ?? prof?.coach_courts
          );
          extraCourts.forEach((c) => {
            if (!courtNames.includes(c)) courtNames.push(c);
          });

          const extraAreas = normalizeStringArray(
            row.areas ?? row.area ?? row.location ?? prof?.coach_areas
          );
          extraAreas.forEach((a) => areaNames.add(a));

          const rawRate =
            row.hourly_rate ??
            row.rate ??
            prof?.coach_rate ??
            prof?.hourly_rate ??
            null;
          const parsedRate =
            rawRate !== null &&
            rawRate !== undefined &&
            rawRate !== '' &&
            Number(rawRate) > 0
              ? Number(rawRate)
              : null;

          const levels = normalizeStringArray(
            row.levels_taught ??
              row.skill_levels ??
              prof?.levels_taught ??
              prof?.coach_levels
          );
          const specialties = normalizeStringArray(
            row.specialties ?? prof?.coach_specialties ?? prof?.specialties
          );

          const fullName =
            row.full_name ||
            prof?.full_name ||
            (rawEmail ? rawEmail.split('@')[0] : 'Motion Coach');

          const nickname = String(
            row.nickname ??
              prof?.nickname ??
              prof?.display_name ??
              prof?.username ??
              ''
          ).trim();

          return {
            id: String(row.id),
            userId: userId || null,
            name: String(fullName).trim(),
            nickname:
              nickname &&
              nickname.toLowerCase() !== String(fullName).trim().toLowerCase()
                ? nickname
                : undefined,
            avatarUrl: row.avatar_url || prof?.avatar_url || null,
            sport: String(
              row.primary_sport || row.sport || prof?.coach_sport || 'Badminton'
            ).trim(),
            hourlyRate:
              parsedRate !== null && !isNaN(parsedRate) ? parsedRate : null,
            levelsTaught: levels,
            specialties,
            areas: Array.from(areaNames),
            courts: courtNames,
            whyHireYou:
              String(row.why_hire_you || row.bio || '').trim() || undefined,
            experience:
              String(row.coaching_experience || row.experience || '').trim() ||
              undefined,
            experiences: normalizeExperiences(row.coaching_experiences),
            bio: String(row.bio || prof?.bio || '').trim() || undefined,
          };
        });

        setCoaches(mapped);
      } catch (err) {
        console.error('Error loading certified coaches:', err);
        setCoaches([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadApprovedCoaches();
    return () => {
      cancelled = true;
    };
  }, [venues]);

  const availableAreas = useMemo(() => {
    const areaSet = new Set<string>(DEFAULT_AREAS);
    venues.forEach((v) => {
      if (v.area?.trim()) areaSet.add(v.area.trim());
    });
    coaches.forEach((c) => {
      c.areas.forEach((a) => {
        if (a.trim()) areaSet.add(a.trim());
      });
    });
    return Array.from(areaSet);
  }, [venues, coaches]);

  const availableSpecialties = useMemo(() => {
    const specSet = new Set<string>(SPECIALTY_OPTIONS);
    coaches.forEach((c) => {
      c.specialties.forEach((s) => {
        if (s.trim()) specSet.add(s.trim());
      });
    });
    return Array.from(specSet);
  }, [coaches]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedSport !== 'All sports' ||
    selectedLevel !== 'All' ||
    selectedArea !== 'Anywhere in Bangkok' ||
    selectedSpecialty !== 'All Specialties';

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedSport('All sports');
    setSelectedLevel('All');
    setSelectedArea('Anywhere in Bangkok');
    setSelectedSpecialty('All Specialties');
  };

  const filteredCoaches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return coaches.filter((coach) => {
      const sportMatch =
        selectedSport === 'All sports' ||
        coach.sport.toLowerCase() === selectedSport.toLowerCase();

      const levelMatch =
        selectedLevel === 'All' ||
        coach.levelsTaught.some(
          (lvl) => lvl.toLowerCase() === selectedLevel.toLowerCase()
        );

      const areaMatch =
        selectedArea === 'Anywhere in Bangkok' ||
        coach.areas.some((a) =>
          a.toLowerCase().includes(selectedArea.toLowerCase())
        );

      const specialtyMatch =
        selectedSpecialty === 'All Specialties' ||
        coach.specialties.some(
          (spec) => spec.toLowerCase() === selectedSpecialty.toLowerCase()
        );

      const searchableText = [
        coach.name,
        coach.nickname || '',
        coach.sport,
        coach.whyHireYou || '',
        coach.experience || '',
        coach.bio || '',
        ...coach.courts,
        ...coach.areas,
        ...coach.specialties,
        ...coach.levelsTaught,
      ]
        .join(' ')
        .toLowerCase();

      const queryMatch = !q || searchableText.includes(q);

      return (
        sportMatch && levelMatch && areaMatch && specialtyMatch && queryMatch
      );
    });
  }, [
    coaches,
    searchQuery,
    selectedSport,
    selectedLevel,
    selectedArea,
    selectedSpecialty,
  ]);

  const getInitials = (name: string) =>
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');

  const selectedBannerPrefs = selectedCoach
    ? getStoredCoachBanner(selectedCoach.userId || selectedCoach.id)
    : { bannerStyle: 'court-green' as CoachBannerStyle, bannerUrl: '' };

  return (
    <section className="mx-auto min-h-[80vh] max-w-7xl px-5 py-10 lg:px-8 lg:py-14">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 flex items-center gap-2 text-sm font-bold text-black/55 dark:text-[#F7F8F4]/60 hover:text-black dark:hover:text-[#F7F8F4]"
      >
        <ArrowLeft size={17} /> {t('Back to discovery')}
      </button>

      {/* PAGE HEADER (FIGMA 105:2) */}
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-[.16em] text-[#101310] dark:text-[#F7F8F4]">
            <span className="inline-block h-1 w-4 rounded-full bg-[#d8ff3e]" />
            {t('FIND COACHES')}
          </div>
          <h1 className="text-4xl font-black uppercase italic tracking-[-.04em] text-[#101310] dark:text-[#F7F8F4] sm:text-5xl">
            {t('Level up your game.')}
          </h1>
          <p className="mt-2 max-w-xl text-sm text-black/60 dark:text-[#F7F8F4]/65">
            {t('Level up your footwork, technique, and match play with Motion-certified coaches across Bangkok.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canEditCoachProfile && onEditCoachProfile && (
            <button
              type="button"
              onClick={onEditCoachProfile}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] px-4 py-2 text-xs font-black text-[#101310] dark:text-[#F7F8F4] shadow-sm transition hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Pencil size={13} />
              {t('Edit My Coach Profile')}
            </button>
          )}
        </div>
      </div>

      {/* FILTER BAR (FIGMA 105:2 PILL PANEL) */}
      <div className="mt-8 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 dark:border-white/10 pb-3.5">
          <h2 className="text-base font-black text-[#101310] dark:text-[#F7F8F4]">
            {t('Filter coaches')}
          </h2>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-1.5">
              <Search
                size={15}
                className="shrink-0 text-black/40 dark:text-[#F7F8F4]/40"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('Coach name, nickname, or court...')}
                className="w-44 sm:w-56 bg-transparent text-xs font-semibold text-[#101310] dark:text-[#F7F8F4] placeholder:text-black/40 dark:placeholder:text-[#F7F8F4]/40 outline-none"
              />
            </label>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 hover:text-[#101310] dark:hover:text-[#F7F8F4] transition"
              >
                {t('Reset filters')}
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {/* LEVEL PILLS */}
          <div>
            <p className="mb-2 text-[10px] font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/55">
              {t('Level')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {LEVEL_OPTIONS.map((level) => {
                const active = selectedLevel === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setSelectedLevel(level)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-black transition ${
                      active
                        ? 'bg-[#d8ff3e] text-[#101310]'
                        : 'bg-[#f7f8f4] dark:bg-[#0B0B0C] text-[#101310] dark:text-[#F7F8F4] border border-black/10 dark:border-white/10 hover:border-black/25 dark:hover:border-white/25'
                    }`}
                  >
                    {level === 'All' ? t('Any level') : tData(level)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* SPORT PILLS */}
          <div>
            <p className="mb-2 text-[10px] font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/55">
              {t('Sport')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SPORTS_LIST.map((s) => {
                const active = selectedSport === s.name;
                return (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setSelectedSport(s.name)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-black transition ${
                      active
                        ? 'bg-[#d8ff3e] text-[#101310]'
                        : 'bg-[#f7f8f4] dark:bg-[#0B0B0C] text-[#101310] dark:text-[#F7F8F4] border border-black/10 dark:border-white/10 hover:border-black/25 dark:hover:border-white/25'
                    }`}
                  >
                    {tData(s.name)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* SPECIALTY SELECT */}
          <div>
            <p className="mb-2 text-[10px] font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/55">
              {t('Specialty')}
            </p>
            <div className="flex items-center gap-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-1.5 max-w-xs">
              <Award
                size={15}
                className="shrink-0 text-black/45 dark:text-[#F7F8F4]/45"
              />
              <MotionSelect
                fullWidth
                value={selectedSpecialty}
                onChange={setSelectedSpecialty}
                options={availableSpecialties.map((spec) => ({
                  value: spec,
                  label: tData(spec),
                }))}
                buttonClassName="!border-0 !bg-transparent !px-0 !py-0.5 !ring-0"
              />
            </div>
          </div>

          {/* LOCATION SELECT */}
          <div>
            <p className="mb-2 text-[10px] font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/55">
              {t('Location')}
            </p>
            <div className="flex items-center gap-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-1.5 max-w-xs">
              <MapPin
                size={15}
                className="shrink-0 text-black/45 dark:text-[#F7F8F4]/45"
              />
              <MotionSelect
                fullWidth
                value={selectedArea}
                onChange={setSelectedArea}
                options={availableAreas.map((areaName) => ({
                  value: areaName,
                  label: tData(areaName),
                }))}
                buttonClassName="!border-0 !bg-transparent !px-0 !py-0.5 !ring-0"
              />
            </div>
          </div>
        </div>
      </div>

      {/* SECTION TITLE */}
      <div className="mt-8 flex items-center justify-between gap-3">
        <h2 className="text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
          {t('Browse coaches')}
        </h2>
        <span className="text-xs font-bold text-black/50 dark:text-[#F7F8F4]/60">
          {filteredCoaches.length === 1
            ? t('1 coach available')
            : t('{n} coaches available', { n: filteredCoaches.length })}
        </span>
      </div>

      {/* COACH GRID */}
      {loading ? (
        <div className="mt-12 text-center text-sm font-bold text-black/50 dark:text-[#F7F8F4]/60">
          {t('Loading certified coaches...')}
        </div>
      ) : filteredCoaches.length > 0 ? (
        <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCoaches.map((coach) => {
            const initials = getInitials(coach.name);

            return (
              <div
                key={coach.id}
                onClick={() => setSelectedCoach(coach)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedCoach(coach);
                  }
                }}
                className="group flex cursor-pointer flex-col justify-between rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-black/25 dark:hover:border-white/25 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#d8ff3e]/60"
              >
                <div className="w-full">
                  {/* TOP ROW: AVATAR + NAME / SPORT */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-[#101310] dark:bg-[#d8ff3e] text-sm font-black text-[#d8ff3e] dark:text-[#101310]">
                      {coach.avatarUrl ? (
                        <img
                          src={coach.avatarUrl}
                          alt={coach.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        initials || <UserCheck size={20} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
                          {coach.name}
                        </h3>
                        {coach.nickname && (
                          <span className="rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-2 py-0.5 text-[10px] font-black text-[#5d7112] dark:text-[#d8ff3e]">
                            &ldquo;{coach.nickname}&rdquo;
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs font-bold text-black/55 dark:text-[#F7F8F4]/60">
                        {t('{sport} Coach', { sport: tData(coach.sport) })}
                      </p>
                    </div>
                  </div>

                  {/* FOCUS & LEVEL SUMMARY */}
                  <div className="mt-4">
                    <p className="text-sm font-black text-[#101310] dark:text-[#F7F8F4]">
                      {coach.specialties.length > 0
                        ? coach.specialties.slice(0, 2).map(tData).join(' & ')
                        : t('{sport} Coaching', { sport: tData(coach.sport) })}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-black/50 dark:text-[#F7F8F4]/55">
                      {coach.levelsTaught.length > 0
                        ? coach.levelsTaught.slice(0, 2).map(tData).join(', ')
                        : t('All levels')}{' '}
                      · {t('1-on-1 / Group')}
                    </p>
                  </div>

                  {/* WHY TRAIN WITH ME BOX */}
                  <div className="mt-4 rounded-2xl border border-black/5 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-3.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                      {t('Why train with me?')}
                    </p>
                    <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-black/75 dark:text-[#F7F8F4]/80">
                      {coach.whyHireYou || coach.bio || t('No bio added yet.')}
                    </p>
                  </div>
                </div>

                {/* CARD FOOTER: LOCATION + RATE & VOLT VIEW PROFILE BUTTON */}
                <div className="mt-5 flex items-end justify-between gap-3 pt-1">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-black/55 dark:text-[#F7F8F4]/60">
                      {coach.areas[0] || coach.courts[0] || t('Bangkok')}
                    </p>
                    {coach.hourlyRate !== null ? (
                      <p className="text-sm font-black text-[#101310] dark:text-[#F7F8F4]">
                        {t('{price}/hr', { price: money(coach.hourlyRate) })}
                      </p>
                    ) : (
                      <p className="text-xs font-bold text-black/45 dark:text-[#F7F8F4]/50">
                        {t('Rate on request')}
                      </p>
                    )}
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#d8ff3e] px-3.5 py-2 text-xs font-black text-[#101310] transition group-hover:bg-[#c9f02e]">
                    {t('View profile')} <ArrowUpRight size={14} />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-8 rounded-3xl border border-dashed border-black/20 dark:border-white/15 bg-white dark:bg-[#16171A] p-12 text-center">
          <p className="text-3xl">🎾</p>
          <h3 className="mt-3 text-xl font-black text-[#101310] dark:text-[#F7F8F4]">
            {t('No coaches match your filters')}
          </h3>
          <p className="mt-1 text-xs text-black/55 dark:text-[#F7F8F4]/60">
            {t('Try clearing one or more filters to view all certified Motion coaches.')}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-5 py-2.5 text-xs font-bold text-white dark:text-[#101310] transition hover:bg-black/80 dark:hover:bg-[#c9f02e]"
            >
              {t('Reset filters')}
            </button>
          )}
        </div>
      )}

      {/* REUSABLE COACH PROFILE MODAL */}
      {selectedCoach && (
        <CoachProfileModal
          coach={selectedCoach}
          bannerStyle={selectedBannerPrefs.bannerStyle}
          bannerUrl={selectedBannerPrefs.bannerUrl}
          onClose={() => setSelectedCoach(null)}
          onEdit={
            canEditCoachProfile &&
            onEditCoachProfile &&
            (!selectedCoach.userId ||
              !currentUserId ||
              selectedCoach.userId === currentUserId)
              ? () => {
                  setSelectedCoach(null);
                  onEditCoachProfile();
                }
              : undefined
          }
          editLabel={t('Edit as coach')}
        />
      )}
    </section>
  );
}