'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ShieldAlert,
  Clock,
  Briefcase,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  partnerService,
  type SportConfig,
  type CoachingExperienceItem,
} from '@/lib/services/partnerService';
import type { Venue } from '@/lib/data';
import { useLanguage } from '@/components/LanguageProvider';

const VENUE_SPORT_OPTIONS = [
  'Badminton',
  'Tennis',
  'Padel',
  'Pickleball',
  'Basketball',
  'Futsal',
  'Squash',
  'Table Tennis',
];

const createEmptyExperience = (): CoachingExperienceItem => ({
  id:
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  organization: '',
  role: '',
  startDate: '',
  endDate: '',
  isCurrent: false,
  description: '',
});

export default function PartnerOnboardingView({
  user,
  venues,
  initialMode = 'venue_form',
  hasActiveVenue = false,
  hasActiveCoach = false,
  onBack,
  onAuthModalOpen,
  onCoachRegistered,
}: {
  user: any;
  venues: Venue[];
  initialMode?: 'venue_form' | 'coach_form' | 'apply_venue';
  hasActiveVenue?: boolean;
  hasActiveCoach?: boolean;
  onBack: () => void;
  onAuthModalOpen: () => void;
  onCoachRegistered?: () => void;
}) {
  const { t, tData, tError } = useLanguage();
  const [mode, setMode] = useState<'venue_form' | 'coach_form' | 'apply_venue' | 'success'>(initialMode);
  const [selectedAffiliateVenueId, setSelectedAffiliateVenueId] = useState('');
  const [selectedAffiliateSport, setSelectedAffiliateSport] = useState('');
  const [coachLinks, setCoachLinks] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Derive synchronous known approval from already-loaded props so there is zero flash on mount
  const knownVenueApproved = Boolean(
    user?.id &&
      (hasActiveVenue ||
        venues.some((v) => v.user_id === user.id || v.owner_id === user.id))
  );
  const knownCoachApproved = Boolean(user?.id && hasActiveCoach);

  const [venueAppStatus, setVenueAppStatus] = useState<'pending_motion_approval' | 'approved' | null>(
    knownVenueApproved ? 'approved' : null
  );
  const [coachAppStatus, setCoachAppStatus] = useState<'pending_motion_approval' | 'approved' | null>(
    knownCoachApproved ? 'approved' : null
  );
  const [checkingStatus, setCheckingStatus] = useState<boolean>(
    Boolean(user?.id) && !knownVenueApproved && !knownCoachApproved
  );

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg('');
  }, [initialMode]);

  useEffect(() => {
    if (knownVenueApproved) {
      setVenueAppStatus('approved');
    }
  }, [knownVenueApproved]);

  useEffect(() => {
    if (knownCoachApproved) {
      setCoachAppStatus('approved');
    }
  }, [knownCoachApproved]);

  const [venueData, setVenueData] = useState({
    name: '',
    sports: ['Badminton'] as string[],
    sportConfigs: {
      Badminton: {
        total_courts: 4,
        price_per_hour: 350,
        operating_hours: { open_time: '08:00', close_time: '22:00', slot_duration_minutes: 60 },
      },
    } as Record<string, SportConfig>,
    area: 'Sukhumvit',
    address: '',
    description: '',
  });

  const [coachData, setCoachData] = useState({
    sport: 'Badminton',
    whyHireYou: '',
    experiences: [createEmptyExperience()] as CoachingExperienceItem[],
  });

  const fetchApplicationStatuses = useCallback(async () => {
    if (!user?.id) {
      setVenueAppStatus(null);
      setCoachAppStatus(null);
      setCheckingStatus(false);
      return;
    }

    const { venueStatus, coachStatus } =
      await partnerService.getUserApplicationStatuses(user.id);

    setVenueAppStatus(
      venueStatus === 'approved' || knownVenueApproved
        ? 'approved'
        : venueStatus
        ? 'pending_motion_approval'
        : null
    );
    setCoachAppStatus(
      coachStatus === 'approved' || knownCoachApproved
        ? 'approved'
        : coachStatus
        ? 'pending_motion_approval'
        : null
    );
    if (coachStatus === 'approved' || knownCoachApproved) {
      onCoachRegistered?.();
      const links = await partnerService.getCoachAffiliations(user.id, user.email);
      setCoachLinks(links.filter((l) => l.venue_id));
    }
    setCheckingStatus(false);
  }, [user?.id, user?.email, knownVenueApproved, knownCoachApproved, onCoachRegistered]);

  useEffect(() => {
    fetchApplicationStatuses();
  }, [fetchApplicationStatuses]);

  const isVenueLocked = Boolean(venueAppStatus);
  const isCoachLocked = Boolean(coachAppStatus);

  const toggleVenueSport = (sportName: string) => {
    setVenueData((prev) => {
      const exists = prev.sports.includes(sportName);
      if (exists) {
        if (prev.sports.length === 1) return prev;
        const nextSports = prev.sports.filter((s) => s !== sportName);
        const nextConfigs = { ...prev.sportConfigs };
        delete nextConfigs[sportName];
        return { ...prev, sports: nextSports, sportConfigs: nextConfigs };
      }

      return {
        ...prev,
        sports: [...prev.sports, sportName],
        sportConfigs: {
          ...prev.sportConfigs,
          [sportName]: {
            total_courts: 2,
            price_per_hour: 350,
            operating_hours: {
              open_time: '08:00',
              close_time: '22:00',
              slot_duration_minutes: 60,
            },
          },
        },
      };
    });
  };

  const updateSportConfigField = (
    sportName: string,
    field: 'total_courts' | 'price_per_hour',
    value: number
  ) => {
    setVenueData((prev) => ({
      ...prev,
      sportConfigs: {
        ...prev.sportConfigs,
        [sportName]: {
          ...prev.sportConfigs[sportName],
          [field]: value,
        },
      },
    }));
  };

  const handleAddExperience = () => {
    setCoachData((prev) => ({
      ...prev,
      experiences: [...prev.experiences, createEmptyExperience()],
    }));
  };

  const handleRemoveExperience = (id: string) => {
    setCoachData((prev) => ({
      ...prev,
      experiences: prev.experiences.filter((exp) => exp.id !== id),
    }));
  };

  const handleUpdateExperience = <K extends keyof CoachingExperienceItem>(
    id: string,
    field: K,
    value: CoachingExperienceItem[K]
  ) => {
    setCoachData((prev) => ({
      ...prev,
      experiences: prev.experiences.map((exp) =>
        exp.id === id
          ? {
              ...exp,
              [field]: value,
              ...(field === 'isCurrent' && value === true ? { endDate: '' } : {}),
            }
          : exp
      ),
    }));
  };

  if (!user) {
    const isCoachView = initialMode === 'coach_form' || initialMode === 'apply_venue';
    return (
      <section className="mx-auto min-h-[75vh] max-w-3xl px-5 py-12 text-center">
        <button
          onClick={onBack}
          className="mb-6 flex items-center gap-2 text-sm font-bold text-black/55 dark:text-[#F7F8F4]/60 hover:text-black dark:hover:text-[#F7F8F4]"
        >
          <ArrowLeft size={17} /> {t('Back to discovery')}
        </button>
        <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-8 sm:p-12 shadow-sm">
          <ShieldAlert className="mx-auto text-[#81971d] dark:text-[#d8ff3e]" size={40} />
          <h1 className="mt-4 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">
            {isCoachView ? t('Coach Registration') : t('Venue Registration')}
          </h1>
          <p className="mt-2 text-sm text-black/60 dark:text-[#F7F8F4]/70">
            {isCoachView
              ? t('Please sign in or create an account to apply as a certified coach on Motion.')
              : t('Please sign in or create an account to list your courts and partner with Motion.')}
          </p>
          <button
            onClick={onAuthModalOpen}
            className="mt-6 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-8 py-3.5 text-xs font-bold text-white dark:text-[#101310] hover:bg-[#30372a] dark:hover:bg-[#c9f02e]"
          >
            {t('Sign In / Sign Up')}
          </button>
        </div>
      </section>
    );
  }

  const handleVenueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVenueLocked) {
      setErrorMsg(t('You already have an active or pending venue application.'));
      return;
    }

    if (venueData.sports.length === 0) {
      setErrorMsg(t('Please select at least one sport for your venue.'));
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    const totalCourtsSum = venueData.sports.reduce(
      (sum, s) => sum + Number(venueData.sportConfigs[s]?.total_courts || 0),
      0
    );
    const primarySport = venueData.sports[0];
    const primaryPrice = Number(venueData.sportConfigs[primarySport]?.price_per_hour || 350);

    const res = await partnerService.submitVenueApplication(user.id, {
      name: venueData.name,
      sport: venueData.sports.join(', '),
      sports: venueData.sports,
      sportConfigs: venueData.sportConfigs,
      area: venueData.area,
      address: venueData.address,
      totalCourts: totalCourtsSum,
      price: primaryPrice,
      description: venueData.description,
      applicantEmail: user.email,
    });

    setSubmitting(false);

    if (res.success) {
      setVenueAppStatus('pending_motion_approval');
      await fetchApplicationStatuses();
      setSuccessMsg(
        t('Your venue application has been submitted! Motion will review and approve your listing shortly.')
      );
      setMode('success');
    } else if (
      res.error?.includes('unique_active_venue_application_per_user') ||
      res.error?.includes('duplicate')
    ) {
      setVenueAppStatus('pending_motion_approval');
      setErrorMsg(t('You already have a venue application under review.'));
    } else {
      setErrorMsg(tError(res.error) || t('Failed to submit application.'));
    }
  };

  const handleCoachSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCoachLocked) {
      setErrorMsg(t('You already have an active or pending coach application on Motion.'));
      return;
    }

    if (!coachData.whyHireYou.trim()) {
      setErrorMsg(t('Please tell players why they should hire you.'));
      return;
    }

    const cleanedExperiences = coachData.experiences.filter(
      (exp) =>
        exp.organization.trim() ||
        exp.role.trim() ||
        exp.startDate ||
        exp.description.trim()
    );

    const incompleteExp = cleanedExperiences.find(
      (exp) =>
        !exp.organization.trim() ||
        !exp.startDate ||
        (!exp.isCurrent && !exp.endDate) ||
        !exp.description.trim()
    );

    if (incompleteExp) {
      setErrorMsg(
        t('Please complete the venue/company, dates, and description for each coaching experience entry (or remove unused entries).')
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    const res = await partnerService.submitCoachApplication(user.id, {
      coachName: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Coach',
      coachEmail: user.email || '',
      sport: coachData.sport,
      whyHireYou: coachData.whyHireYou,
      experiences: cleanedExperiences,
    });

    setSubmitting(false);

    if (res.success) {
      setCoachAppStatus('pending_motion_approval');
      await fetchApplicationStatuses();
      setSuccessMsg(
        t('Your coach application has been submitted! Motion HQ will review your credentials and notify you once certified.')
      );
      setMode('success');
    } else if (res.error?.includes('duplicate')) {
      setCoachAppStatus('pending_motion_approval');
      setErrorMsg(t('Your coach application is already under review by Motion HQ.'));
    } else {
      setErrorMsg(tError(res.error) || t('Failed to submit coach application.'));
    }
  };

  const statusLoadingSkeleton = (
    <div className="mt-6 rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-10 text-center">
      <div className="mx-auto h-9 w-9 animate-pulse rounded-full bg-black/10 dark:bg-white/10" />
      <div className="mx-auto mt-3 h-4 w-48 animate-pulse rounded-full bg-black/10 dark:bg-white/10" />
      <div className="mx-auto mt-2 h-3 w-64 animate-pulse rounded-full bg-black/5 dark:bg-white/5" />
    </div>
  );

  return (
    <section className="mx-auto min-h-[75vh] max-w-4xl px-5 py-10 lg:px-8 lg:py-14">
      <button
        onClick={onBack}
        className="mb-6 flex items-center gap-2 text-sm font-bold text-black/55 dark:text-[#F7F8F4]/60 hover:text-black dark:hover:text-[#F7F8F4]"
      >
        <ArrowLeft size={17} /> {t('Back to discovery')}
      </button>

      {/* VENUE REGISTRATION PAGE */}
      {mode === 'venue_form' && (
        <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 sm:p-10 shadow-sm">
          <p className="text-xs font-black uppercase tracking-[.2em] text-[#81971d] dark:text-[#d8ff3e]">
            {t('FOR VENUES')}
          </p>
          <h1 className="mt-1 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">
            {t('Venue Registration')}
          </h1>
          <p className="text-xs text-black/55 dark:text-[#F7F8F4]/65 mt-1">
            {t('List your courts across one or multiple sports, configure hourly rates, and manage bookings.')}
          </p>

          {checkingStatus && !isVenueLocked ? (
            statusLoadingSkeleton
          ) : isVenueLocked ? (
            <div className="mt-6 rounded-2xl border border-[#81971d]/30 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-6 text-center">
              {venueAppStatus === 'approved' ? (
                <>
                  <CheckCircle2 className="mx-auto text-[#81971d] dark:text-[#d8ff3e]" size={36} />
                  <h2 className="mt-3 text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
                    {t('Your Venue is Approved')}
                  </h2>
                  <p className="mt-1 text-xs text-black/60 dark:text-[#F7F8F4]/65">
                    {t('Head to your Dashboard to manage your courts, rates, and bookings.')}
                  </p>
                </>
              ) : (
                <>
                  <Clock className="mx-auto text-[#81971d] dark:text-[#d8ff3e]" size={36} />
                  <h2 className="mt-3 text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
                    {t('Venue Application Under Review')}
                  </h2>
                  <p className="mt-1 text-xs text-black/60 dark:text-[#F7F8F4]/65">
                    {t('We have received your venue registration and will notify you once approved.')}
                  </p>
                </>
              )}
              <button
                type="button"
                onClick={onBack}
                className="mt-5 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-6 py-2.5 text-xs font-black text-white dark:text-[#101310]"
              >
                {t('Return to Discovery')}
              </button>
            </div>
          ) : (
            <form onSubmit={handleVenueSubmit} className="mt-6 space-y-5">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                    {t('Venue Name *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={venueData.name}
                    onChange={(e) => setVenueData({ ...venueData, name: e.target.value })}
                    placeholder={t('e.g. Smash Arena Sukhumvit')}
                    className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                    {t('Area *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={venueData.area}
                    onChange={(e) => setVenueData({ ...venueData, area: e.target.value })}
                    placeholder={t('e.g. Rama 9')}
                    className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                  {t('Sports Offered * (Select one or more)')}
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {VENUE_SPORT_OPTIONS.map((sport) => {
                    const isSelected = venueData.sports.includes(sport);
                    return (
                      <button
                        key={sport}
                        type="button"
                        onClick={() => toggleVenueSport(sport)}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-black transition ${
                          isSelected
                            ? 'border-[#101310] dark:border-[#d8ff3e] bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                            : 'border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-black/70 dark:text-[#F7F8F4]/75 hover:border-black/35'
                        }`}
                      >
                        {isSelected ? `✓ ${tData(sport)}` : `+ ${tData(sport)}`}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 space-y-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-4">
                  {venueData.sports.map((sport) => {
                    const cfg = venueData.sportConfigs[sport] || {
                      total_courts: 2,
                      price_per_hour: 350,
                    };
                    return (
                      <div
                        key={sport}
                        className="grid grid-cols-1 gap-3 sm:grid-cols-[1.2fr_1fr_1fr] sm:items-center border-b border-black/5 dark:border-white/5 pb-2.5 last:border-b-0 last:pb-0"
                      >
                        <span className="text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                          {tData(sport)}
                        </span>

                        <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/70">
                          <span>{t('Courts:')}</span>
                          <input
                            type="number"
                            min={1}
                            max={50}
                            required
                            value={cfg.total_courts}
                            onChange={(e) =>
                              updateSportConfigField(
                                sport,
                                'total_courts',
                                Math.max(1, Number(e.target.value))
                              )
                            }
                            className="w-20 rounded-lg border border-black/15 dark:border-white/10 bg-white dark:bg-[#16171A] px-2.5 py-1 text-right text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4] outline-none"
                          />
                        </label>

                        <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/70">
                          <span>{t('Rate (฿/hr):')}</span>
                          <input
                            type="number"
                            min={50}
                            required
                            value={cfg.price_per_hour}
                            onChange={(e) =>
                              updateSportConfigField(
                                sport,
                                'price_per_hour',
                                Math.max(0, Number(e.target.value))
                              )
                            }
                            className="w-24 rounded-lg border border-black/15 dark:border-white/10 bg-white dark:bg-[#16171A] px-2.5 py-1 text-right text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4] outline-none"
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                  {t('Address *')}
                </label>
                <input
                  type="text"
                  required
                  value={venueData.address}
                  onChange={(e) => setVenueData({ ...venueData, address: e.target.value })}
                  placeholder={t('Full address for map placement')}
                  className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                  {t('Description')}
                </label>
                <textarea
                  rows={3}
                  value={venueData.description}
                  onChange={(e) => setVenueData({ ...venueData, description: e.target.value })}
                  placeholder={t('Facilities, parking availability, air-conditioning details...')}
                  className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-3 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                />
              </div>

              {errorMsg && <p className="text-xs font-bold text-red-600 dark:text-red-400">{tData(errorMsg)}</p>}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={onBack}
                  className="rounded-full border border-black/10 dark:border-white/10 px-6 py-3 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 rounded-full bg-[#d8ff3e] py-3 text-xs font-black text-[#101310] hover:bg-[#c9f02e] disabled:opacity-50"
                >
                  {submitting ? t('Submitting Application...') : t('Submit Venue for Review')}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* COACH REGISTRATION PAGE */}
      {mode === 'coach_form' && (
        <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 sm:p-10 shadow-sm">
          <p className="text-xs font-black uppercase tracking-[.2em] text-[#81971d] dark:text-[#d8ff3e]">
            {t('FOR COACHES')}
          </p>
          <h1 className="mt-1 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">
            {t('Coach Registration')}
          </h1>
          <p className="text-xs text-black/55 dark:text-[#F7F8F4]/65 mt-1">
            {t('Apply to become a certified coach on Motion. Once approved by Motion HQ, you can apply to specific venues anytime from your account menu.')}
          </p>

          {checkingStatus && !isCoachLocked ? (
            statusLoadingSkeleton
          ) : isCoachLocked ? (
            <div className="mt-6 rounded-2xl border border-[#81971d]/30 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-6 text-center">
              {coachAppStatus === 'approved' ? (
                <>
                  <CheckCircle2 className="mx-auto text-[#81971d] dark:text-[#d8ff3e]" size={36} />
                  <h2 className="mt-3 text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
                    {t("You're a Certified Coach on Motion")}
                  </h2>
                  <p className="mt-1 text-xs text-black/60 dark:text-[#F7F8F4]/65">
                    {t('Open your Dashboard from your account menu or use Apply to a Venue to connect with partner venues.')}
                  </p>
                </>
              ) : (
                <>
                  <Clock className="mx-auto text-[#81971d] dark:text-[#d8ff3e]" size={36} />
                  <h2 className="mt-3 text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
                    {t('Coach Application Under Review')}
                  </h2>
                  <p className="mt-1 text-xs text-black/60 dark:text-[#F7F8F4]/65">
                    {t("Motion HQ is reviewing your coaching credentials. Once approved, you'll unlock your Coach Dashboard and can apply to venues.")}
                  </p>
                </>
              )}
              <button
                type="button"
                onClick={onBack}
                className="mt-5 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-6 py-2.5 text-xs font-black text-white dark:text-[#101310]"
              >
                {t('Return to Discovery')}
              </button>
            </div>
          ) : (
            <form onSubmit={handleCoachSubmit} className="mt-6 space-y-6">
              <div>
                <label className="block text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                  {t('Coaching Sport *')}
                </label>
                <select
                  value={coachData.sport}
                  onChange={(e) => setCoachData({ ...coachData, sport: e.target.value })}
                  className="mt-1 w-full sm:max-w-xs rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2.5 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                >
                  <option value="Badminton">{t('Badminton')}</option>
                  <option value="Tennis">{t('Tennis')}</option>
                  <option value="Padel">{t('Padel')}</option>
                  <option value="Pickleball">{t('Pickleball')}</option>
                  <option value="Basketball">{t('Basketball')}</option>
                  <option value="Futsal">{t('Futsal')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                  {t('Why should people hire you *')}
                </label>
                <textarea
                  rows={3}
                  required
                  value={coachData.whyHireYou}
                  onChange={(e) =>
                    setCoachData({ ...coachData, whyHireYou: e.target.value })
                  }
                  placeholder={t('Highlight your coaching style, certifications, tournament achievements, or what makes your sessions stand out...')}
                  className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-3 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                      <Briefcase size={14} className="text-[#81971d] dark:text-[#d8ff3e]" />
                      {t('Coaching Experience')}
                    </label>
                    <p className="mt-0.5 text-[11px] text-black/45 dark:text-[#F7F8F4]/55">
                      {t('Add venues, academies, or clubs you have coached at, how long you worked there, and what you did.')}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddExperience}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-1.5 text-xs font-black text-[#101310] dark:text-[#F7F8F4] transition hover:border-black/40 dark:hover:border-[#d8ff3e] hover:text-[#586c12] dark:hover:text-[#d8ff3e]"
                  >
                    <Plus size={14} /> {t('Add experience')}
                  </button>
                </div>

                {coachData.experiences.length === 0 ? (
                  <div className="mt-3 rounded-2xl border border-dashed border-black/15 dark:border-white/15 bg-[#f7f8f4]/60 dark:bg-[#0B0B0C]/60 p-6 text-center">
                    <p className="text-xs text-black/50 dark:text-[#F7F8F4]/60">
                      {t('No coaching experience added yet.')}
                    </p>
                    <button
                      type="button"
                      onClick={handleAddExperience}
                      className="mt-2.5 inline-flex items-center gap-1 text-xs font-black text-[#586c12] dark:text-[#d8ff3e] hover:underline"
                    >
                      <Plus size={14} /> {t('Add your first experience')}
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 space-y-4">
                    {coachData.experiences.map((exp, index) => (
                      <div
                        key={exp.id}
                        className="rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-4 sm:p-5 space-y-3.5"
                      >
                        <div className="flex items-center justify-between border-b border-black/5 dark:border-white/5 pb-2.5">
                          <span className="text-[11px] font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/60">
                            {t('Position #{n}', { n: index + 1 })}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveExperience(exp.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline"
                          >
                            <Trash2 size={13} /> {t('Remove')}
                          </button>
                        </div>

                        <div className="grid sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                              {t('Company / Venue *')}
                            </label>
                            <input
                              type="text"
                              value={exp.organization}
                              onChange={(e) =>
                                handleUpdateExperience(exp.id, 'organization', e.target.value)
                              }
                              placeholder={t('e.g. Smash Arena Bangkok / National Academy')}
                              className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                              {t('Role / Title')}
                            </label>
                            <input
                              type="text"
                              value={exp.role}
                              onChange={(e) =>
                                handleUpdateExperience(exp.id, 'role', e.target.value)
                              }
                              placeholder={t('e.g. Head Coach / Junior Academy Coach')}
                              className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid sm:grid-cols-2 gap-3.5 items-end">
                          <div>
                            <label className="block text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                              {t('Start Date *')}
                            </label>
                            <input
                              type="month"
                              value={exp.startDate}
                              onChange={(e) =>
                                handleUpdateExperience(exp.id, 'startDate', e.target.value)
                              }
                              className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between">
                              <label className="block text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                                {t('End Date')} {!exp.isCurrent && '*'}
                              </label>
                              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-black/65 dark:text-[#F7F8F4]/75 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={exp.isCurrent}
                                  onChange={(e) =>
                                    handleUpdateExperience(
                                      exp.id,
                                      'isCurrent',
                                      e.target.checked
                                    )
                                  }
                                  className="h-3.5 w-3.5 accent-[#81971d]"
                                />
                                {t('Currently coaching here')}
                              </label>
                            </div>
                            <input
                              type="month"
                              disabled={exp.isCurrent}
                              value={exp.isCurrent ? '' : exp.endDate}
                              onChange={(e) =>
                                handleUpdateExperience(exp.id, 'endDate', e.target.value)
                              }
                              placeholder={exp.isCurrent ? t('Present') : ''}
                              className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none disabled:opacity-45"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                            {t('What you did *')}
                          </label>
                          <textarea
                            rows={2}
                            value={exp.description}
                            onChange={(e) =>
                              handleUpdateExperience(exp.id, 'description', e.target.value)
                            }
                            placeholder={t('Describe the age/skill levels you trained, group clinics vs. 1-on-1s, tournament prep, or key results...')}
                            className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-2.5 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {errorMsg && <p className="text-xs font-bold text-red-600 dark:text-red-400">{tData(errorMsg)}</p>}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={onBack}
                  className="rounded-full border border-black/10 dark:border-white/10 px-6 py-3 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 rounded-full bg-[#101310] dark:bg-[#d8ff3e] py-3 text-xs font-black text-white dark:text-[#101310] hover:bg-[#30372a] dark:hover:bg-[#c9f02e] disabled:opacity-50"
                >
                  {submitting ? t('Submitting Application...') : t('Submit Coach Application')}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* SUCCESS CONFIRMATION */}
      {mode === 'success' && (
        <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-8 text-center sm:p-12 shadow-sm">
          <CheckCircle2 className="mx-auto text-[#81971d] dark:text-[#d8ff3e]" size={48} />
          <h2 className="mt-4 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">
            {t('Registration Complete!')}
          </h2>
          <p className="mt-2 text-sm text-black/60 dark:text-[#F7F8F4]/70 max-w-md mx-auto">
            {successMsg}
          </p>
          <button
            onClick={onBack}
            className="mt-6 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-8 py-3.5 text-xs font-bold text-white dark:text-[#101310] hover:bg-[#30372a] dark:hover:bg-[#c9f02e]"
          >
            {t('Return to Discovery')}
          </button>
        </div>
      )}

      {/* APPLY TO A VENUE (FOR CERTIFIED COACHES) */}
      {mode === 'apply_venue' && (
        <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 sm:p-10 shadow-sm">
          <p className="text-xs font-black uppercase tracking-[.2em] text-[#81971d] dark:text-[#d8ff3e]">
            {t('COACH AFFILIATIONS')}
          </p>
          <h1 className="mt-1 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">
            {t('Apply to a Venue')}
          </h1>
          <p className="text-xs text-black/55 dark:text-[#F7F8F4]/65 mt-1">
            {t('Choose a partner venue on Motion and the sport you want to coach there. The venue owner will review your application in their Control Center.')}
          </p>

          {checkingStatus && coachAppStatus !== 'approved' ? (
            statusLoadingSkeleton
          ) : coachAppStatus !== 'approved' ? (
            <div className="mt-6 rounded-2xl border border-[#81971d]/30 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-6 text-center">
              <ShieldAlert className="mx-auto text-[#81971d] dark:text-[#d8ff3e]" size={36} />
              <h2 className="mt-3 text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
                {t('Certified Coach Account Required')}
              </h2>
              <p className="mt-1 text-xs text-black/60 dark:text-[#F7F8F4]/65">
                {coachAppStatus === 'pending_motion_approval'
                  ? t('Your coach application is currently being reviewed by Motion HQ. Once approved, you can apply to venues here.')
                  : t('Please apply to become a certified coach on Motion first before applying to specific venues.')}
              </p>
              <button
                type="button"
                onClick={() => setMode('coach_form')}
                className="mt-5 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-6 py-2.5 text-xs font-black text-white dark:text-[#101310]"
              >
                {coachAppStatus === 'pending_motion_approval'
                  ? t('View Application Status')
                  : t('Apply as a Coach')}
              </button>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!selectedAffiliateVenueId) return;
                const targetVenue = venues.find((v) => v.id === selectedAffiliateVenueId);
                if (!targetVenue) return;

                setSubmitting(true);
                setErrorMsg('');
                const res = await partnerService.applyCoachToVenue(
                  user.id,
                  { id: targetVenue.id, name: targetVenue.name },
                  {
                    coachName:
                      user.user_metadata?.full_name || user.email?.split('@')[0],
                    coachEmail: user.email,
                    sport: selectedAffiliateSport || undefined,
                  }
                );
                setSubmitting(false);

                if (!res.success) {
                  setErrorMsg(tError(res.error) || t('Could not send venue application.'));
                  return;
                }

                setSuccessMsg(
                  t('Your coaching application has been sent to {name}! They will review it in their Venue Control Center.', { name: targetVenue.name })
                );
                setMode('success');
              }}
              className="mt-6 space-y-5"
            >
              <div>
                <label className="block text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                  {t('Select Partner Venue *')}
                </label>
                <select
                  required
                  value={selectedAffiliateVenueId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedAffiliateVenueId(nextId);
                    const target = venues.find((v) => v.id === nextId);
                    const sportsList = target
                      ? Array.isArray((target as any).sports) &&
                        (target as any).sports.length > 0
                        ? (target as any).sports
                        : String(target.sport || '')
                            .split(/[,/|]+/)
                            .map((s) => s.trim())
                            .filter(Boolean)
                      : [];
                    setSelectedAffiliateSport(sportsList[0] || '');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2.5 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                >
                  <option value="">{t('Choose a venue...')}</option>
                  {venues
                    .filter(
                      (v) =>
                        !coachLinks.some(
                          (link) =>
                            link.venue_id === v.id &&
                            [
                              'approved',
                              'pending_venue_approval',
                              'pending_coach_approval',
                            ].includes(link.status)
                        )
                    )
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({tData(v.area)} · {tData(v.sport)})
                      </option>
                    ))}
                </select>
              </div>

              {selectedAffiliateVenueId && (() => {
                const target = venues.find((v) => v.id === selectedAffiliateVenueId);
                const sportsList = target
                  ? Array.isArray((target as any).sports) &&
                    (target as any).sports.length > 0
                    ? (target as any).sports
                    : String(target.sport || '')
                        .split(/[,/|]+/)
                        .map((s) => s.trim())
                        .filter(Boolean)
                  : [];

                if (sportsList.length === 0) return null;

                return (
                  <div>
                    <label className="block text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                      {t('Sport You Will Coach at {name} *', { name: target?.name ?? '' })}
                    </label>
                    <select
                      value={selectedAffiliateSport}
                      onChange={(e) => setSelectedAffiliateSport(e.target.value)}
                      className="mt-1.5 w-full sm:max-w-xs rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2.5 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                    >
                      {sportsList.map((s: string) => (
                        <option key={s} value={s}>
                          {tData(s)}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })()}

              {errorMsg && (
                <p className="text-xs font-bold text-red-600 dark:text-red-400">
                  {tData(errorMsg)}
                </p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={onBack}
                  className="rounded-full border border-black/10 dark:border-white/10 px-6 py-3 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting || !selectedAffiliateVenueId}
                  className="flex-1 rounded-full bg-[#d8ff3e] py-3 text-xs font-black text-[#101310] hover:bg-[#c9f02e] disabled:opacity-50"
                >
                  {submitting ? t('Sending Application...') : t('Send Application to Venue')}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}