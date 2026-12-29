'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  RefreshCw,
  Search,
  Building2,
  Flag,
  UserCheck,
  Check,
  X,
  Trash2,
  Briefcase,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import {
  partnerService,
  type CoachVenueAffiliation,
} from '@/lib/services/partnerService';
import ReportsPanel from '@/components/ReportsPanel';
import { moderationService, type PlayerReport } from '@/lib/services/moderationService';
import { useLanguage } from '@/components/LanguageProvider';

// Reports are also protected by is_motion_admin() in the database: when this
// list changes, update that function too (supabase/migrations/20261231_*.sql).
const SUPER_ADMINS = [
  'darylhsu45@gmail.com',
  'mingtan0403@gmail.com',
  'motionsportsapp@gmail.com',
  'kvorakijkamjorn@gmail.com',
];

export default function MotionAdminCenter({
  user,
  onBack,
  onVenueApproved,
  onOpenProfile,
}: {
  user: any;
  onBack: () => void;
  onVenueApproved?: () => void;
  onOpenProfile: (id: string) => void;
}) {
  const { t, tData, tError, tDate } = useLanguage();
  const [entityTab, setEntityTab] = useState<'venues' | 'coaches' | 'reports'>('venues');
  const [subTab, setSubTab] = useState<'pending' | 'active'>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);

  // Venue states
  const [pendingVenues, setPendingVenues] = useState<any[]>([]);
  const [activeVenues, setActiveVenues] = useState<any[]>([]);

  // Coach states
  const [pendingCoaches, setPendingCoaches] = useState<CoachVenueAffiliation[]>([]);
  const [activeCoaches, setActiveCoaches] = useState<CoachVenueAffiliation[]>([]);

  // Player reports
  const [reports, setReports] = useState<PlayerReport[]>([]);
  const [reportsError, setReportsError] = useState<unknown>(null);
  const openReports = reports.filter((r) => r.status === 'open').length;

  const isSuperAdmin = Boolean(
    user?.email && SUPER_ADMINS.includes(user.email.toLowerCase())
  );

  const loadAllData = useCallback(async () => {
    setLoading(true);
    const [pVenues, aVenues, pCoaches, aCoaches] = await Promise.all([
      partnerService.getPendingVenueApplications(),
      partnerService.getAllVenues(),
      partnerService.getPendingCoachApplications(),
      partnerService.getActiveCoaches(),
      moderationService
        .getReports()
        .then((list) => {
          setReports(list);
          setReportsError(null);
        })
        .catch(setReportsError),
    ]);
    setPendingVenues(pVenues);
    setActiveVenues(aVenues);
    setPendingCoaches(pCoaches);
    setActiveCoaches(aCoaches);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isSuperAdmin) {
      loadAllData();
    }
  }, [isSuperAdmin, loadAllData]);

  const filteredPendingVenues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pendingVenues;
    return pendingVenues.filter((v) =>
      `${v.name || ''} ${v.id || ''} ${v.user_id || ''} ${v.applicant_email || ''} ${v.area || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [pendingVenues, searchQuery]);

  const filteredActiveVenues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeVenues;
    return activeVenues.filter((v) =>
      `${v.name || ''} ${v.id || ''} ${v.owner_id || ''} ${v.user_id || ''} ${v.area || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [activeVenues, searchQuery]);

  const filteredPendingCoaches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pendingCoaches;
    return pendingCoaches.filter((c) =>
      `${c.coach_name || ''} ${c.coach_email || ''} ${c.sport || ''} ${c.coach_user_id || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [pendingCoaches, searchQuery]);

  const filteredActiveCoaches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeCoaches;
    return activeCoaches.filter((c) =>
      `${c.coach_name || ''} ${c.coach_email || ''} ${c.sport || ''} ${c.coach_user_id || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [activeCoaches, searchQuery]);

  if (!isSuperAdmin) {
    return (
      <section className="mx-auto min-h-[75vh] max-w-3xl px-5 py-12 text-center">
        <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-10">
          <ShieldAlert className="mx-auto text-red-500" size={40} />
          <h1 className="mt-4 text-2xl font-black">{t('Restricted Access')}</h1>
          <p className="mt-2 text-xs text-black/60 dark:text-[#F7F8F4]/60">
            {t('This area is restricted to Motion HQ administrators.')}
          </p>
          <button
            onClick={onBack}
            className="mt-6 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-6 py-2.5 text-xs font-black text-white dark:text-[#101310]"
          >
            {t('Back to Discovery')}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto min-h-[85vh] max-w-6xl px-5 py-8 lg:px-8">
      <button
        onClick={onBack}
        className="mb-6 flex items-center gap-2 text-sm font-bold text-black/55 dark:text-[#F7F8F4]/60 hover:text-black dark:hover:text-[#F7F8F4]"
      >
        <ArrowLeft size={16} /> {t('Back to dashboard')}
      </button>

      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-black/10 dark:border-white/10 pb-6">
        <div>
          <span className="inline-block rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-3 py-1 text-[10px] font-black uppercase tracking-widest text-[#d8ff3e] dark:text-[#101310]">
            {t('INTERNAL HQ ONLY')}
          </span>
          <h1 className="mt-2.5 text-3xl sm:text-4xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
            {t('Motion HQ Control Center')}
          </h1>
          <p className="mt-1 text-xs text-black/55 dark:text-[#F7F8F4]/60">
            {t('Manage venue & certified coach approvals and clear test records.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* ENTITY SWITCHER: VENUES VS COACHES */}
          <div className="inline-flex items-center rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-1 shadow-xs">
            <button
              type="button"
              onClick={() => {
                setEntityTab('venues');
                setSubTab('pending');
              }}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition ${
                entityTab === 'venues'
                  ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                  : 'text-black/60 dark:text-[#F7F8F4]/65 hover:text-black dark:hover:text-[#F7F8F4]'
              }`}
            >
              <Building2 size={14} />
              {t('Venues')}
              {pendingVenues.length > 0 && (
                <span className="ml-1 rounded-full bg-[#d8ff3e] dark:bg-[#101310] px-1.5 py-0.2 text-[10px] font-black text-[#101310] dark:text-[#d8ff3e]">
                  {pendingVenues.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setEntityTab('coaches');
                setSubTab('pending');
              }}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition ${
                entityTab === 'coaches'
                  ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                  : 'text-black/60 dark:text-[#F7F8F4]/65 hover:text-black dark:hover:text-[#F7F8F4]'
              }`}
            >
              <UserCheck size={14} />
              {t('Coaches')}
              {pendingCoaches.length > 0 && (
                <span className="ml-1 rounded-full bg-[#d8ff3e] dark:bg-[#101310] px-1.5 py-0.2 text-[10px] font-black text-[#101310] dark:text-[#d8ff3e]">
                  {pendingCoaches.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setEntityTab('reports');
              }}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition ${
                entityTab === 'reports'
                  ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                  : 'text-black/60 dark:text-[#F7F8F4]/65 hover:text-black dark:hover:text-[#F7F8F4]'
              }`}
            >
              <Flag size={14} />
              {t('Reports')}
              {openReports > 0 && (
                <span className="ml-1 rounded-full bg-[#d8ff3e] dark:bg-[#101310] px-1.5 py-0.2 text-[10px] font-black text-[#101310] dark:text-[#d8ff3e]">
                  {openReports}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={loadAllData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] px-4 py-2 text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {t('Refresh')}
          </button>
        </div>
      </div>

      {entityTab === 'reports' ? (
        <ReportsPanel
          reports={reports}
          error={reportsError}
          loading={loading}
          onChanged={loadAllData}
          onOpenProfile={onOpenProfile}
        />
      ) : (
      <>
      {/* SEARCH BAR */}
      <div className="mt-6">
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-black/40 dark:text-[#F7F8F4]/40"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              entityTab === 'venues'
                ? t('Search by venue name, venue ID, or owner ID...')
                : t('Search by coach name, email, sport, or user ID...')
            }
            className="w-full rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] py-3 pl-11 pr-4 text-xs font-medium text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-[#81971d] dark:focus:border-[#d8ff3e]"
          />
        </div>
      </div>

      {/* SUB-TABS: PENDING VS ACTIVE */}
      <div className="mt-5 flex items-center gap-6 border-b border-black/10 dark:border-white/10">
        <button
          type="button"
          onClick={() => setSubTab('pending')}
          className={`pb-3 text-xs font-black transition border-b-2 ${
            subTab === 'pending'
              ? 'border-[#101310] dark:border-[#d8ff3e] text-[#101310] dark:text-[#F7F8F4]'
              : 'border-transparent text-black/45 dark:text-[#F7F8F4]/50 hover:text-black dark:hover:text-[#F7F8F4]'
          }`}
        >
          {entityTab === 'venues'
            ? t('Pending Applications ({n})', { n: filteredPendingVenues.length })
            : t('Pending Coach Applications ({n})', { n: filteredPendingCoaches.length })}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('active')}
          className={`pb-3 text-xs font-black transition border-b-2 ${
            subTab === 'active'
              ? 'border-[#101310] dark:border-[#d8ff3e] text-[#101310] dark:text-[#F7F8F4]'
              : 'border-transparent text-black/45 dark:text-[#F7F8F4]/50 hover:text-black dark:hover:text-[#F7F8F4]'
          }`}
        >
          {entityTab === 'venues'
            ? t('Active Venues ({n})', { n: filteredActiveVenues.length })
            : t('Active Coaches ({n})', { n: filteredActiveCoaches.length })}
        </button>
      </div>

      {/* CONTENT AREA */}
      {loading ? (
        <div className="mt-8 rounded-3xl border border-dashed border-black/15 dark:border-white/15 p-12 text-center text-xs font-bold text-black/45 dark:text-[#F7F8F4]/50">
          {t('Loading HQ records...')}
        </div>
      ) : entityTab === 'venues' ? (
        subTab === 'pending' ? (
          filteredPendingVenues.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-dashed border-black/15 dark:border-white/15 p-12 text-center text-xs font-bold text-black/45 dark:text-[#F7F8F4]/50">
              {t('No pending venue applications found.')}
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {filteredPendingVenues.map((app) => (
                <div
                  key={app.id}
                  className="flex flex-col gap-4 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 sm:flex-row sm:items-center sm:justify-between shadow-xs"
                >
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#81971d] dark:text-[#d8ff3e]">
                      {tData(app.sport)} · {tData(app.area)}
                    </span>
                    <h3 className="mt-0.5 text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
                      {app.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-black/55 dark:text-[#F7F8F4]/60">
                      {app.address} · {app.total_courts === 1 ? t('1 court') : t('{n} courts', { n: app.total_courts })} ·{' '} {t('{price}/hr', { price: `฿${app.price}` })}
                    </p>
                    <p className="mt-1 text-[11px] font-mono text-black/45 dark:text-[#F7F8F4]/50">
                      {t('Applicant:')} {app.applicant_email || app.user_id}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={actionId === app.id}
                      onClick={async () => {
                        setActionId(app.id);
                        const res = await partnerService.approveVenueApplication(app.id);
                        setActionId(null);
                        if (!res.success) {
                          alert(tError(res.error));
                          return;
                        }
                        await loadAllData();
                        onVenueApproved?.();
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#d8ff3e] px-4 py-2 text-xs font-black text-[#101310] hover:bg-[#cbf528] disabled:opacity-50"
                    >
                      {actionId === app.id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Check size={14} />
                      )}
                      {t('Approve')}
                    </button>

                    <button
                      type="button"
                      disabled={actionId === app.id}
                      onClick={async () => {
                        setActionId(app.id);
                        await partnerService.rejectVenueApplication(app.id);
                        setActionId(null);
                        await loadAllData();
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-4 py-2 text-xs font-black text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      <X size={14} /> {t('Reject')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : filteredActiveVenues.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-black/15 dark:border-white/15 p-12 text-center text-xs font-bold text-black/45 dark:text-[#F7F8F4]/50">
            {t('No active venues found.')}
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {filteredActiveVenues.map((venue) => (
              <div
                key={venue.id}
                className="flex flex-col gap-3 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-5 sm:flex-row sm:items-center sm:justify-between shadow-xs"
              >
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#81971d] dark:text-[#d8ff3e]">
                    {tData(venue.sport)} · {tData(venue.area)}
                  </span>
                  <h3 className="mt-0.5 text-base font-black text-[#101310] dark:text-[#F7F8F4]">
                    {venue.name}
                  </h3>
                  <p className="mt-0.5 text-[11px] font-mono text-black/45 dark:text-[#F7F8F4]/50">
                    {t('ID:')} {venue.id} · {t('Owner:')} {venue.owner_id || venue.user_id || 'N/A'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={actionId === venue.id}
                  onClick={async () => {
                    if (
                      !confirm(
                        t('Delete "{name}" and reset its owner\'s application?', { name: venue.name })
                      )
                    ) {
                      return;
                    }
                    setActionId(venue.id);
                    const res = await partnerService.deleteVenueAndResetUser(
                      venue.id,
                      venue.owner_id || venue.user_id
                    );
                    setActionId(null);
                    if (!res.success) {
                      alert(tError(res.error));
                      return;
                    }
                    await loadAllData();
                    onVenueApproved?.();
                  }}
                  className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3.5 py-2 text-xs font-black text-red-600 dark:text-red-400 hover:bg-red-100"
                >
                  <Trash2 size={13} /> {t('Delete Venue')}
                </button>
              </div>
            ))}
          </div>
        )
      ) : /* COACHES TAB */ subTab === 'pending' ? (
        filteredPendingCoaches.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-black/15 dark:border-white/15 p-12 text-center text-xs font-bold text-black/45 dark:text-[#F7F8F4]/50">
            {t('No pending certified coach applications found.')}
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {filteredPendingCoaches.map((coach) => (
              <div
                key={coach.id}
                className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#81971d] dark:text-[#d8ff3e]">
                      {t('CERTIFIED COACH APPLICATION')} · {tData(coach.sport)}
                    </span>
                    <h3 className="mt-0.5 text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
                      {coach.coach_name}
                    </h3>
                    <p className="mt-0.5 text-xs font-mono text-black/50 dark:text-[#F7F8F4]/60">
                      {coach.coach_email} · {t('User ID:')} {coach.coach_user_id}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={actionId === coach.id}
                      onClick={async () => {
                        setActionId(coach.id);
                        const res = await partnerService.approveCoachApplication(
                          coach.id
                        );
                        setActionId(null);
                        if (!res.success) {
                          alert(tError(res.error));
                          return;
                        }
                        await loadAllData();
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#d8ff3e] px-4 py-2 text-xs font-black text-[#101310] hover:bg-[#cbf528] disabled:opacity-50"
                    >
                      {actionId === coach.id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Check size={14} />
                      )}
                      {t('Approve Coach')}
                    </button>

                    <button
                      type="button"
                      disabled={actionId === coach.id}
                      onClick={async () => {
                        setActionId(coach.id);
                        const res = await partnerService.rejectCoachApplication(
                          coach.id
                        );
                        setActionId(null);
                        if (!res.success) {
                          alert(tError(res.error));
                          return;
                        }
                        await loadAllData();
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-4 py-2 text-xs font-black text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      <X size={14} /> {t('Reject')}
                    </button>
                  </div>
                </div>

                {/* Pitch: Why should people hire you */}
                {coach.bio && (
                  <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-4">
                    <p className="text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                      {t('Why should people hire you')}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#101310] dark:text-[#F7F8F4]">
                      {coach.bio}
                    </p>
                  </div>
                )}

                {/* Coaching Experience Timeline */}
                {Array.isArray(coach.coaching_experiences) &&
                  coach.coaching_experiences.length > 0 && (
                    <div className="space-y-2">
                      <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                        <Briefcase size={12} /> {t('Coaching Experience ({n})', { n: coach.coaching_experiences.length })}
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {coach.coaching_experiences.map((exp, i) => (
                          <div
                            key={exp.id || i}
                            className="rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-3.5 text-xs"
                          >
                            <p className="font-black text-[#101310] dark:text-[#F7F8F4]">
                              {exp.role || t('Coach')} · {exp.organization}
                            </p>
                            <p className="mt-0.5 text-[11px] font-semibold text-[#81971d] dark:text-[#d8ff3e]">
                              {tDate(exp.startDate)} —{' '}
                              {exp.isCurrent ? t('Present') : tDate(exp.endDate)}
                            </p>
                            <p className="mt-1 text-[11px] text-black/65 dark:text-[#F7F8F4]/70">
                              {exp.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            ))}
          </div>
        )
      ) : filteredActiveCoaches.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-black/15 dark:border-white/15 p-12 text-center text-xs font-bold text-black/45 dark:text-[#F7F8F4]/50">
          {t('No active certified coaches found.')}
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {filteredActiveCoaches.map((coach) => (
            <div
              key={coach.id}
              className="flex flex-col gap-3 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-5 sm:flex-row sm:items-center sm:justify-between shadow-xs"
            >
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#81971d] dark:text-[#d8ff3e]">
                  {t('CERTIFIED COACH')} · {tData(coach.sport)}
                </span>
                <h3 className="mt-0.5 text-base font-black text-[#101310] dark:text-[#F7F8F4]">
                  {coach.coach_name}
                </h3>
                <p className="mt-0.5 text-[11px] font-mono text-black/45 dark:text-[#F7F8F4]/50">
                  {coach.coach_email} · {t('ID:')} {coach.coach_user_id}
                </p>
              </div>

              <button
                type="button"
                disabled={actionId === coach.id}
                onClick={async () => {
                  if (
                    !confirm(
                      t('Remove certified coach "{name}" and all their venue affiliations?', { name: coach.coach_name })
                    )
                  ) {
                    return;
                  }
                  setActionId(coach.id);
                  const res =
                    await partnerService.deleteCoachProfileAndAffiliations(
                      coach.coach_user_id,
                      coach.id
                    );
                  setActionId(null);
                  if (!res.success) {
                    alert(tError(res.error));
                    return;
                  }
                  await loadAllData();
                }}
                className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3.5 py-2 text-xs font-black text-red-600 dark:text-red-400 hover:bg-red-100"
              >
                <Trash2 size={13} /> {t('Remove Coach')}
              </button>
            </div>
          ))}
        </div>
      )}
      </>
      )}
    </section>
  );
}