'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  Building2,
  Check,
  Copy,
  MapPin,
  Search,
  Sparkles,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { SPORTS_LIST, money } from '@/lib/constants';
import type { Venue } from '@/lib/data';
import { useLanguage } from '@/components/LanguageProvider';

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

export default function CoachDirectoryView({
  venues,
  onBack,
  onApplyCoachOpen: _onApplyCoachOpen,
}: {
  venues: Venue[];
  onBack: () => void;
  onApplyCoachOpen?: () => void;
}) {
  const { t, tData } = useLanguage();
  const [coaches, setCoaches] = useState<CoachListing[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedCoach, setSelectedCoach] = useState<CoachListing | null>(null);
  const [copiedId, setCopiedId] = useState(false);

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

  // Close modal with Escape key
  useEffect(() => {
    if (!selectedCoach) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedCoach(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCoach]);

  const handleCopyCoachId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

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

  return (
    <section className="mx-auto min-h-[80vh] max-w-7xl px-5 py-10 lg:px-8 lg:py-14">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 flex items-center gap-2 text-sm font-bold text-black/55 dark:text-[#F7F8F4]/60 hover:text-black dark:hover:text-[#F7F8F4]"
      >
        <ArrowLeft size={17} /> {t('Back to discovery')}
      </button>

      {/* PAGE HEADER */}
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-1.5 text-xs font-bold text-[#101310] dark:text-[#F7F8F4]">
            <Sparkles size={14} className="text-[#829e12] dark:text-[#d8ff3e]" />{' '}
            {t('CERTIFIED MOTION COACHES')}
          </div>
          <h1 className="text-4xl font-black tracking-[-.06em] text-[#101310] dark:text-[#F7F8F4] sm:text-5xl">
            {t('Find your coach.')}
          </h1>
          <p className="mt-2 max-w-xl text-sm text-black/60 dark:text-[#F7F8F4]/65">
            {t('Level up your footwork, technique, and match play with Motion-certified coaches across Bangkok.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-black/50 dark:text-[#F7F8F4]/60">
            {filteredCoaches.length === 1
              ? t('1 coach available')
              : t('{n} coaches available', { n: filteredCoaches.length })}
          </span>
        </div>
      </div>

      {/* FILTER BAR */}
      <div className="mt-8 space-y-3 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-[1.3fr_1fr_1fr_1fr_auto]">
          {/* SEARCH INPUT */}
          <label className="flex items-center gap-3 rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-4 py-2.5">
            <Search
              size={17}
              className="shrink-0 text-black/40 dark:text-[#F7F8F4]/40"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('Coach name, nickname, or court...')}
              className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-[#101310] dark:text-[#F7F8F4] placeholder:text-black/40 dark:placeholder:text-[#F7F8F4]/40 outline-none"
            />
          </label>

          {/* SPORT FILTER */}
          <label className="flex items-center gap-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2.5">
            <Trophy
              size={16}
              className="shrink-0 text-black/45 dark:text-[#F7F8F4]/45"
            />
            <select
              value={selectedSport}
              onChange={(e) => setSelectedSport(e.target.value)}
              className="w-full bg-transparent text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
            >
              {SPORTS_LIST.map((s) => (
                <option key={s.name} value={s.name}>
                  {tData(s.name)}
                </option>
              ))}
            </select>
          </label>

          {/* LOCATION / AREA FILTER */}
          <label className="flex items-center gap-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2.5">
            <MapPin
              size={16}
              className="shrink-0 text-black/45 dark:text-[#F7F8F4]/45"
            />
            <select
              value={selectedArea}
              onChange={(e) => setSelectedArea(e.target.value)}
              className="w-full bg-transparent text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
            >
              {availableAreas.map((areaName) => (
                <option key={areaName} value={areaName}>
                  {tData(areaName)}
                </option>
              ))}
            </select>
          </label>

          {/* SPECIALTY FILTER */}
          <label className="flex items-center gap-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2.5">
            <Award
              size={16}
              className="shrink-0 text-black/45 dark:text-[#F7F8F4]/45"
            />
            <select
              value={selectedSpecialty}
              onChange={(e) => setSelectedSpecialty(e.target.value)}
              className="w-full bg-transparent text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
            >
              {availableSpecialties.map((spec) => (
                <option key={spec} value={spec}>
                  {tData(spec)}
                </option>
              ))}
            </select>
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-4 py-2.5 text-xs font-bold text-black/70 dark:text-[#F7F8F4]/80 transition hover:bg-black/5 dark:hover:bg-white/10"
            >
              {t('Reset')}
            </button>
          )}
        </div>

        {/* LEVEL OF SPORT PILLS (ALL, BEGINNER, INTERMEDIATE, COMPETITIVE) */}
        <div className="flex flex-wrap items-center gap-2 border-t border-black/5 dark:border-white/5 pt-3">
          <span className="mr-1 text-[11px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
            {t('Level:')}
          </span>
          {LEVEL_OPTIONS.map((level) => {
            const active = selectedLevel === level;
            return (
              <button
                key={level}
                type="button"
                onClick={() => setSelectedLevel(level)}
                className={`rounded-full px-4 py-1.5 text-xs font-black transition ${
                  active
                    ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                    : 'bg-[#f7f8f4] dark:bg-[#0B0B0C] text-black/65 dark:text-[#F7F8F4]/70 border border-black/10 dark:border-white/10 hover:border-black/30'
                }`}
              >
                {tData(level)}
              </button>
            );
          })}
        </div>
      </div>

      {/* COACH GRID */}
      {loading ? (
        <div className="mt-12 text-center text-sm font-bold text-black/50 dark:text-[#F7F8F4]/60">
          {t('Loading certified coaches...')}
        </div>
      ) : filteredCoaches.length > 0 ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCoaches.map((coach) => {
            const initials = getInitials(coach.name);

            return (
              <button
                key={coach.id}
                type="button"
                onClick={() => {
                  setCopiedId(false);
                  setSelectedCoach(coach);
                }}
                className="flex cursor-pointer flex-col justify-between rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-black/25 dark:hover:border-white/25 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#ff5c39]/40"
              >
                <div className="w-full">
                  {/* TOP ROW: AVATAR + NAME / NICKNAME + RATE */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#101310] dark:bg-[#d8ff3e] text-sm font-black text-[#d8ff3e] dark:text-[#101310]">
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
                          <h2 className="truncate text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
                            {coach.name}
                          </h2>
                          {coach.nickname && (
                            <span className="rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-2.5 py-0.5 text-[11px] font-black text-[#5d7112] dark:text-[#d8ff3e]">
                              &ldquo;{coach.nickname}&rdquo;
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-[#ff5c39] dark:text-[#d8ff3e]">
                          <Trophy size={12} />
                          {t('{sport} Coach', { sport: tData(coach.sport) })}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-base font-black text-[#101310] dark:text-[#F7F8F4]">
                        {coach.hourlyRate !== null
                          ? t('{price}/hr', { price: money(coach.hourlyRate) })
                          : t('Rate TBD')}
                      </p>
                      <span className="text-[10px] font-bold uppercase text-black/45 dark:text-[#F7F8F4]/50">
                        {t('1-on-1 / Group')}
                      </span>
                    </div>
                  </div>

                  {/* WHY HIRE YOU */}
                  {coach.whyHireYou && (
                    <div className="mt-4 rounded-2xl border border-black/5 dark:border-white/10 bg-[#f7f8f4]/80 dark:bg-[#0B0B0C]/70 p-3">
                      <p className="text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                        {t('Why train with me')}
                      </p>
                      <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-black/75 dark:text-[#F7F8F4]/80">
                        {coach.whyHireYou}
                      </p>
                    </div>
                  )}

                  {/* SKILL LEVELS COACHED & SPECIALTIES */}
                  <div className="mt-4 space-y-2.5">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                        {t('Levels Taught')}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {coach.levelsTaught.length > 0 ? (
                          coach.levelsTaught.map((lvl) => (
                            <span
                              key={lvl}
                              className="rounded-full border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-2.5 py-0.5 text-[11px] font-bold text-[#101310] dark:text-[#F7F8F4]"
                            >
                              {tData(lvl)}
                            </span>
                          ))
                        ) : (
                          <span className="text-[11px] font-semibold text-black/45 dark:text-[#F7F8F4]/50">
                            {t('All levels')}
                          </span>
                        )}
                      </div>
                    </div>

                    {coach.specialties.length > 0 && (
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                          {t('Specialties')}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {coach.specialties.map((spec) => (
                            <span
                              key={spec}
                              className="rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-2.5 py-0.5 text-[11px] font-black text-[#5d7112] dark:text-[#d8ff3e]"
                            >
                              {tData(spec)}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* COURTS THEY COACH AT */}
                <div className="mt-5 w-full border-t border-black/10 dark:border-white/10 pt-3.5">
                  <div className="flex items-start gap-2 text-xs">
                    <Building2
                      size={14}
                      className="mt-0.5 shrink-0 text-[#ff5c39] dark:text-[#d8ff3e]"
                    />
                    <div>
                      <span className="font-black text-[#101310] dark:text-[#F7F8F4]">
                        {t('Courts:')}{' '}
                      </span>
                      {coach.courts.length > 0 ? (
                        <span className="font-semibold text-black/65 dark:text-[#F7F8F4]/70">
                          {coach.courts.join(', ')}
                        </span>
                      ) : (
                        <span className="font-semibold text-black/45 dark:text-[#F7F8F4]/50">
                          {t('Venue affiliations updating soon')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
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

      {/* COACH PROFILE MODAL */}
      {selectedCoach && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setSelectedCoach(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedCoach.name}
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[28px] bg-white dark:bg-[#16171A] shadow-2xl border border-black/10 dark:border-white/10"
          >
            {/* GRADIENT BANNER HEADER */}
            <div className="relative h-36 w-full bg-gradient-to-br from-[#2d380c] via-[#1c2309] to-[#0e1107]">
              <button
                type="button"
                onClick={() => setSelectedCoach(null)}
                aria-label="Close"
                className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-black/45 text-white transition hover:bg-black/70"
              >
                <X size={18} />
              </button>
            </div>

            {/* BODY */}
            <div className="px-6 pb-7">
              {/* AVATAR + SPORT BADGE */}
              <div className="flex items-end justify-between gap-4 -mt-12">
                <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl border-4 border-white dark:border-[#16171A] bg-[#101310] dark:bg-[#d8ff3e] text-2xl font-black text-[#d8ff3e] dark:text-[#101310] shadow-md">
                  {selectedCoach.avatarUrl ? (
                    <img
                      src={selectedCoach.avatarUrl}
                      alt={selectedCoach.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(selectedCoach.name) || <UserCheck size={36} />
                  )}
                </div>

                <div className="mb-1 flex flex-wrap items-center justify-end gap-2">
                  <span className="rounded-full bg-[#fff1ee] dark:bg-[#ff5c39]/15 px-4 py-1.5 text-xs font-black text-[#ff5c39]">
                    {t('{sport} Coach', { sport: tData(selectedCoach.sport) })}
                  </span>
                </div>
              </div>

              {/* NAME + RATE */}
              <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-2xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
                      {selectedCoach.name}
                    </h2>
                    {selectedCoach.nickname && (
                      <span className="rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-2.5 py-0.5 text-xs font-black text-[#5d7112] dark:text-[#d8ff3e]">
                        &ldquo;{selectedCoach.nickname}&rdquo;
                      </span>
                    )}
                  </div>

                  {/* COPYABLE ID PILL */}
                  <div className="mt-2 inline-flex max-w-full items-center gap-2 rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-1.5 text-xs">
                    <span className="font-black text-black/45 dark:text-[#F7F8F4]/50">
                      ID
                    </span>
                    <span className="truncate font-mono text-[11px] text-black/75 dark:text-[#F7F8F4]/80">
                      {selectedCoach.userId || selectedCoach.id}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyCoachId(selectedCoach.userId || selectedCoach.id)
                      }
                      className="inline-flex shrink-0 items-center gap-1 font-bold text-[#ff5c39] hover:opacity-80"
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
                </div>

                <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-4 py-2 text-right">
                  <p className="text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
                    {selectedCoach.hourlyRate !== null
                      ? t('{price}/hr', { price: money(selectedCoach.hourlyRate) })
                      : t('Rate TBD')}
                  </p>
                  <p className="text-[10px] font-bold uppercase text-black/45 dark:text-[#F7F8F4]/50">
                    {t('1-on-1 / Group')}
                  </p>
                </div>
              </div>

              {/* COACH BIO */}
              <div className="mt-5 rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4]/70 dark:bg-[#0B0B0C]/60 p-4">
                <p className="text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                  {t('Coach Bio')}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#101310]/85 dark:text-[#F7F8F4]/85 whitespace-pre-line">
                  {selectedCoach.whyHireYou ||
                    selectedCoach.bio ||
                    t('No bio added yet.')}
                </p>
              </div>

              {/* LEVELS & SPECIALTIES */}
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                    {t('Levels Taught')}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedCoach.levelsTaught.length > 0 ? (
                      selectedCoach.levelsTaught.map((lvl) => (
                        <span
                          key={lvl}
                          className="rounded-full border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-1 text-xs font-bold text-[#101310] dark:text-[#F7F8F4]"
                        >
                          {tData(lvl)}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs font-semibold text-black/50 dark:text-[#F7F8F4]/55">
                        {t('All levels')}
                      </span>
                    )}
                  </div>
                </div>

                {selectedCoach.specialties.length > 0 && (
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                      {t('Specialties')}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {selectedCoach.specialties.map((spec) => (
                        <span
                          key={spec}
                          className="rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-3 py-1 text-xs font-black text-[#5d7112] dark:text-[#d8ff3e]"
                        >
                          {tData(spec)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* COACHING EXPERIENCE TIMELINE */}
              {(selectedCoach.experiences.length > 0 ||
                selectedCoach.experience) && (
                <div className="mt-5">
                  <div className="mb-2.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                    <Briefcase size={13} />
                    {t('Coaching Experience')}
                  </div>

                  {selectedCoach.experiences.length > 0 ? (
                    <div className="space-y-2.5">
                      {selectedCoach.experiences.map((exp, idx) => {
                        const company = exp.company || exp.venue || '';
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
                      {selectedCoach.experience}
                    </p>
                  )}
                </div>
              )}

              {/* AFFILIATED COURTS */}
              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                    {t('Affiliated Partner Venues')}
                  </p>
                  <span className="rounded-full bg-[#f7f8f4] dark:bg-[#0B0B0C] px-2.5 py-0.5 text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/65">
                    {selectedCoach.courts.length}
                  </span>
                </div>

                {selectedCoach.courts.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {selectedCoach.courts.map((court) => (
                      <span
                        key={court}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#fff1ee] dark:bg-[#ff5c39]/15 px-3.5 py-1.5 text-xs font-bold text-[#ff5c39]"
                      >
                        <Building2 size={13} />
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
            </div>
          </div>
        </div>
      )}
    </section>
  );
}