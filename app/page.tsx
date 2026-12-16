'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Calendar,
  Car,
  Check,
  ChevronDown,
  Heart,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  UserCheck,
  Users,
  Wind,
  Zap,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { venueService } from '@/lib/services/venueService';
import { bookingService, type Booking } from '@/lib/services/bookingService';
import { profileService, type UserProfile } from '@/lib/services/profileService';
import { SPORTS_LIST, DEFAULT_VENUE_IMAGE } from '@/lib/constants';
import { useBrowserHistorySync } from '@/hooks/useBrowserHistoryState';
import type { Sport, Venue } from '@/lib/data';

import Navbar from '@/components/Navbar';
import AuthModal from '@/components/AuthModal';
import VenueCard from '@/components/VenueCard';
import VenueModal from '@/components/VenueModal';
import UserBookingsView from '@/components/UserBookingsView';
import Dashboard from '@/components/Dashboard';
import PartnerOnboardingView from '@/components/PartnerOnboardingView';
import MotionAdminCenter from '@/components/MotionAdminCenter';
import ProfileView from '@/components/ProfileView';
import CoachDirectoryView from '@/components/CoachDirectoryView';
import MotionFeed, { type LobbyDraftPrefill } from '@/components/MotionFeed';
import { partnerService } from '@/lib/services/partnerService';

const money = (n?: number | null) => {
  const val = Number(n);
  return `฿${isNaN(val) ? 0 : val.toLocaleString('en-US')}`;
};
const today = new Date();
const dateLabel = (d: Date) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

type ActiveView =
  | 'home'
  | 'coaches'
  | 'find-players'
  | 'profile'
  | 'bookings'
  | 'venue-admin'
  | 'partner-onboarding'
  | 'motion-admin';

const VALID_VIEWS: ActiveView[] = [
  'home',
  'coaches',
  'find-players',
  'profile',
  'bookings',
  'venue-admin',
  'partner-onboarding',
  'motion-admin',
];

function getInitialView(): ActiveView {
  if (typeof window === 'undefined') return 'home';
  const urlView = new URLSearchParams(window.location.search).get('view');
  if (urlView && VALID_VIEWS.includes(urlView as ActiveView)) {
    return urlView as ActiveView;
  }
  const storedView = window.localStorage.getItem('motion_active_view');
  if (storedView && VALID_VIEWS.includes(storedView as ActiveView)) {
    return storedView as ActiveView;
  }
  return 'home';
}

function getInitialPartnerMode(): 'venue_form' | 'coach_form' | 'apply_venue' {
  if (typeof window === 'undefined') return 'venue_form';
  const mode = new URLSearchParams(window.location.search).get('partner');
  if (mode === 'coach_form' || mode === 'venue_form' || mode === 'apply_venue') {
    return mode;
  }
  return 'venue_form';
}

export default function Home() {
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Sort
  const [activeSport, setActiveSport] = useState<Sport>('All sports');
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('Anywhere in Bangkok');
  const [maxPrice, setMaxPrice] = useState('Any price');
  const [heroTimeWindow, setHeroTimeWindow] = useState('18:00 - 20:00');
  const [quickTag, setQuickTag] = useState<string | null>(null);
  const [favoriteVenueIds, setFavoriteVenueIds] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'recommended' | 'price-asc' | 'price-desc'>(
    'price-asc'
  );

  const [selected, setSelected] = useState<Venue | null>(null);
  const [selectedDate, setSelectedDate] = useState(dateLabel(today));
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [confirmed, setConfirmed] = useState<Booking | null>(null);
  const [isConfirmedVisible, setIsConfirmedVisible] = useState(false);
  const [lobbyPrefill, setLobbyPrefill] = useState<LobbyDraftPrefill | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>(getInitialView);
  const [partnerMode, setPartnerMode] = useState<
    'venue_form' | 'coach_form' | 'apply_venue'
  >(getInitialPartnerMode);
  const [hasActiveCoach, setHasActiveCoach] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const venuesRef = useRef<Venue[]>([]);
  venuesRef.current = venues;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const savedFavs = JSON.parse(
          window.localStorage.getItem('motion_favorite_venues') || '[]'
        );
        if (Array.isArray(savedFavs)) setFavoriteVenueIds(savedFavs);
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  useEffect(() => {
    if (confirmed) {
      const frame = requestAnimationFrame(() => setIsConfirmedVisible(true));
      return () => cancelAnimationFrame(frame);
    }
    setIsConfirmedVisible(false);
  }, [confirmed]);

  const closeConfirmedModal = useCallback(() => {
    setIsConfirmedVisible(false);
    setTimeout(() => {
      setConfirmed(null);
    }, 190);
  }, []);

  useEffect(() => {
    if (!confirmed) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeConfirmedModal();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmed, closeConfirmedModal]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('motion_active_view', activeView);
    }
  }, [activeView]);

  const restoreVenueById = useCallback((venueId: string | null) => {
    if (!venueId) {
      setSelected(null);
      return;
    }
    const found = venuesRef.current.find((v) => String(v.id) === String(venueId));
    setSelected(found || null);
  }, []);

  const handleSetActiveView = useCallback((view: string) => {
    setActiveView(
      VALID_VIEWS.includes(view as ActiveView) ? (view as ActiveView) : 'home'
    );
  }, []);

  const { navigateTo } = useBrowserHistorySync({
    activeView,
    setActiveView: handleSetActiveView,
    selectedVenueId: selected?.id || null,
    onRestoreVenueById: restoreVenueById,
  });

  const handleApplyToVenueOpen = () => {
    setPartnerMode('apply_venue');
    navigateTo('partner-onboarding', null);
  };

  const handleCoachesOpen = () => {
    navigateTo('coaches', null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFindPlayersOpen = () => {
    navigateTo('find-players', null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetViews = (pushHistory = true) => {
    if (pushHistory) {
      navigateTo('home', null);
    } else {
      setActiveView('home');
      setSelected(null);
    }
  };

  const handleNavigate = (targetId?: string) => {
    if (activeView !== 'home' || selected) {
      navigateTo('home', null);
    }
    if (targetId) {
      setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    let isMounted = true;

    const hydrateAuthAndProfile = async (sessionUser: any) => {
      if (!sessionUser) {
        if (isMounted) {
          setUser(null);
          setProfile(null);
          setAuthLoading(false);
        }
        return;
      }

      const prof = await profileService.getOrCreate(sessionUser);
      if (isMounted) {
        setUser(sessionUser);
        setProfile(prof);
        setAuthLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      hydrateAuthAndProfile(session?.user ?? null);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        hydrateAuthAndProfile(session?.user ?? null);
      }
    );

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (user?.email) {
      bookingService.getByUserEmail(user.email).then(setBookings);
    } else {
      setBookings([]);
    }
  }, [user?.email]);

  useEffect(() => {
    if (user?.id) {
      partnerService.getUserApplicationStatuses(user.id).then(({ coachStatus }) => {
        setHasActiveCoach(coachStatus === 'approved');
      });
    } else {
      setHasActiveCoach(false);
    }
  }, [user?.id]);

  const loadVenues = async () => {
    const data = await venueService.getAll();
    const safeData = (data || []).map((v) => ({
      ...v,
      facilities: v.facilities || [],
      slots: v.slots || [],
    }));
    setVenues(safeData);
    venuesRef.current = safeData;
    setLoading(false);

    const params = new URLSearchParams(window.location.search);
    const initialVenueId = params.get('venue');
    if (initialVenueId) {
      const found = safeData.find((v) => String(v.id) === String(initialVenueId));
      if (found) setSelected(found);
    }

    return safeData;
  };

  useEffect(() => {
    loadVenues();
  }, []);

  const handleCancelBooking = async (id: string) => {
    setBookings((old) =>
      old.map((b) => (b.id === id ? { ...b, status: 'Cancelled' } : b))
    );
    await bookingService.cancel(id);
  };

  const handleResetFilters = () => {
    setActiveSport('All sports');
    setQuery('');
    setArea('Anywhere in Bangkok');
    setMaxPrice('Any price');
    setQuickTag(null);
  };

  const hasActiveFilters =
    activeSport !== 'All sports' ||
    query.trim() !== '' ||
    area !== 'Anywhere in Bangkok' ||
    maxPrice !== 'Any price' ||
    quickTag !== null;

  const filtered = useMemo(() => {
    const matches = venues.filter((v) => {
      const sportMatch = activeSport === 'All sports' || v.sport === activeSport;
      const q = query.trim().toLowerCase();

      const facilitiesList = Array.isArray(v.facilities) ? v.facilities.join(' ') : '';
      const haystack =
        `${v.name || ''} ${v.sport || ''} ${v.area || ''} ${facilitiesList}`.toLowerCase();

      const queryMatch = !q || haystack.includes(q);
      const areaMatch =
        area === 'Anywhere in Bangkok' ||
        (v.area && v.area.toLowerCase().includes(area.toLowerCase()));
      const priceMatch =
        maxPrice === 'Any price' || (v.price && v.price <= Number(maxPrice));

      let quickTagMatch = true;
      if (quickTag === 'Air conditioning') {
        quickTagMatch =
          haystack.includes('air') ||
          haystack.includes('ac') ||
          haystack.includes('indoor');
      } else if (quickTag === 'Parking') {
        quickTagMatch = haystack.includes('parking');
      } else if (quickTag === 'Under ฿300/hr') {
        quickTagMatch = Boolean(v.price && v.price <= 300);
      } else if (quickTag === 'Coaching') {
        quickTagMatch =
          haystack.includes('coach') || haystack.includes('training');
      } else if (quickTag === 'Favourites') {
        quickTagMatch = favoriteVenueIds.includes(String(v.id));
      }

      return sportMatch && queryMatch && areaMatch && priceMatch && quickTagMatch;
    });

    if (sortBy === 'price-asc') {
      return [...matches].sort((a, b) => (a.price || 0) - (b.price || 0));
    }
    if (sortBy === 'price-desc') {
      return [...matches].sort((a, b) => (b.price || 0) - (a.price || 0));
    }
    return matches;
  }, [venues, activeSport, query, area, maxPrice, quickTag, favoriteVenueIds, sortBy]);

  const featuredVenue = useMemo(() => {
    if (!venues.length) return null;
    return (
      venues.find((v) => v.name?.toLowerCase().includes('winner')) || venues[0]
    );
  }, [venues]);

  const handleForVenuesOpen = () => {
    setPartnerMode('venue_form');
    navigateTo('partner-onboarding', null);
  };

  const handleForCoachesOpen = () => {
    setPartnerMode('coach_form');
    navigateTo('partner-onboarding', null);
  };

  const handleVenueAdminAccess = async () => {
    const latestVenues = await loadVenues();

    const isSuperAdmin =
      user?.email &&
      [
        'darylhsu45@gmail.com',
        'mingtan0403@gmail.com',
        'motionsportsapp@gmail.com',
        'kvorakijkamjorn@gmail.com',
      ].includes(user.email.toLowerCase());

    const userHasActiveVenue =
      Boolean(user?.id) &&
      latestVenues.some((v) => v.user_id === user.id || v.owner_id === user.id);

    let userHasActiveCoach = hasActiveCoach;
    if (user?.id) {
      const { coachStatus } = await partnerService.getUserApplicationStatuses(
        user.id
      );
      userHasActiveCoach = coachStatus === 'approved';
      setHasActiveCoach(userHasActiveCoach);
    }

    if (isSuperAdmin || userHasActiveVenue || userHasActiveCoach) {
      navigateTo('venue-admin', null);
    } else {
      setPartnerMode('venue_form');
      navigateTo('partner-onboarding', null);
    }
  };

  const handleMotionAdminOpen = () => {
    navigateTo('motion-admin', null);
  };

  const handleProfileOpen = () => {
    navigateTo('profile', null);
  };

  const handleBookingsOpen = () => {
    if (user?.email) {
      bookingService.getByUserEmail(user.email).then(setBookings);
    }
    navigateTo('bookings', null);
  };

  const handleOpenVenueModal = (venue: Venue) => {
    navigateTo(activeView, venue.id);
  };

  const handleCloseVenueModal = () => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('venue')) {
      window.history.back();
    } else {
      setSelected(null);
    }
  };

  return (
    <main className="min-h-screen bg-white text-[#0B0B0C] dark:bg-[#0B0B0C] dark:text-white transition-colors">
      {/* STICKY HEADER WRAPPER */}
      <div className="sticky top-0 z-40 transition-colors">
        {/* DARK TOP ANNOUNCEMENT BAR */}
        <div className="bg-[#0B0B0C] text-white px-4 py-2 text-center text-[10px] sm:text-[11px] font-bold uppercase tracking-[.16em] border-b border-white/10">
          <span>FIND YOUR COURT. BOOK YOUR COACH.</span>
          <span className="mx-2 text-[#FF5A36]">✳</span>
          <span>120+ VENUES ACROSS BANGKOK</span>
          <button
            type="button"
            onClick={() => handleNavigate('explore')}
            className="btn-text-bounce ml-2.5 inline-flex items-center gap-0.5 font-extrabold text-[#FF5A36] hover:text-[#ff7b5e]"
          >
            Explore the city <ArrowUpRight size={12} />
          </button>
        </div>

        <Navbar
          user={user}
          profile={profile}
          authLoading={authLoading}
          activeView={activeView}
          partnerMode={partnerMode}
          hasActiveCoach={hasActiveCoach}
          onNavigate={handleNavigate}
          onCoachesOpen={handleCoachesOpen}
          onFindPlayersOpen={handleFindPlayersOpen}
          onProfileOpen={handleProfileOpen}
          onBookingsOpen={handleBookingsOpen}
          onForVenuesOpen={handleForVenuesOpen}
          onForCoachesOpen={handleForCoachesOpen}
          onApplyToVenueOpen={handleApplyToVenueOpen}
          onVenueAdminOpen={handleVenueAdminAccess}
          onMotionAdminOpen={handleMotionAdminOpen}
          onAuthModalOpen={() => setShowAuthModal(true)}
        />
      </div>

      {/* RENDER ACTIVE VIEW BASED ON SYNCED VIEW STATE */}
      {activeView === 'find-players' ? (
        <MotionFeed
          user={user}
          profile={profile}
          authLoading={authLoading}
          venues={venues}
          prefillLobby={lobbyPrefill}
          onClearPrefill={() => setLobbyPrefill(null)}
          onBack={() => resetViews(true)}
          onAuthModalOpen={() => setShowAuthModal(true)}
          onOpenVenue={(v) => handleOpenVenueModal(v)}
          onOpenProfile={handleProfileOpen}
        />
      ) : activeView === 'coaches' ? (
        <CoachDirectoryView
          venues={venues}
          onBack={() => resetViews(true)}
          onApplyCoachOpen={handleForCoachesOpen}
        />
      ) : activeView === 'profile' ? (
        authLoading ? (
          <div className="mx-auto min-h-[70vh] max-w-4xl px-5 py-16 text-center text-sm font-bold text-black/50 dark:text-white/60">
            Loading profile...
          </div>
        ) : user ? (
          <ProfileView
            user={user}
            profile={profile}
            hasActiveCoach={hasActiveCoach}
            onProfileUpdated={(updatedProfile) => {
              setProfile(updatedProfile);
              setUser((prev: any) =>
                prev
                  ? {
                      ...prev,
                      user_metadata: {
                        ...(prev.user_metadata || {}),
                        avatar_url: updatedProfile.avatar_url || '',
                        full_name:
                          updatedProfile.full_name ||
                          updatedProfile.display_name ||
                          prev.user_metadata?.full_name,
                      },
                    }
                  : prev
              );
            }}
            onApplyCoachOpen={handleForCoachesOpen}
            onOpenCoachPortal={() => navigateTo('venue-admin', null)}
          />
        ) : null
      ) : activeView === 'motion-admin' ? (
        <MotionAdminCenter
          user={user}
          onBack={() => resetViews(true)}
          onVenueApproved={loadVenues}
        />
      ) : activeView === 'partner-onboarding' ? (
        <PartnerOnboardingView
          user={user}
          venues={venues}
          initialMode={partnerMode}
          hasActiveVenue={Boolean(
            user?.id &&
              venues.some((v) => v.user_id === user.id || v.owner_id === user.id)
          )}
          hasActiveCoach={hasActiveCoach}
          onBack={() => resetViews(true)}
          onAuthModalOpen={() => setShowAuthModal(true)}
          onCoachRegistered={() => setHasActiveCoach(true)}
        />
      ) : activeView === 'bookings' ? (
        <UserBookingsView
          user={user}
          bookings={bookings}
          onBack={() => resetViews(true)}
          onCancel={handleCancelBooking}
        />
      ) : activeView === 'venue-admin' ? (
        <Dashboard
          user={user}
          bookings={bookings}
          venues={venues}
          hasActiveCoach={hasActiveCoach}
          onBack={() => resetViews(true)}
          onCancel={handleCancelBooking}
          onVenueUpdate={(updatedVenue) => {
            setVenues((prev) =>
              prev.map((v) =>
                v.id === updatedVenue.id
                  ? {
                      ...v,
                      ...updatedVenue,
                      facilities: updatedVenue.facilities || v.facilities || [],
                      slots: updatedVenue.slots || v.slots || [],
                    }
                  : v
              )
            );
          }}
        />
      ) : (
        <>
          {/* FULL-BLEED DARK CINEMATIC HERO MATCHING FIGMA */}
          <section className="relative overflow-hidden bg-[#0B0B0C] text-white">
            <img
              src={DEFAULT_VENUE_IMAGE}
              alt="Badminton player on court"
              className="absolute inset-0 h-full w-full object-cover object-right opacity-55"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(11,11,12,0.96) 0%, rgba(11,11,12,0.82) 48%, rgba(11,11,12,0.36) 100%)',
              }}
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0B0C] via-transparent to-[#0B0B0C]/40" />

            <div className="relative z-10 mx-auto max-w-7xl px-5 pb-12 pt-12 sm:pt-16 lg:px-8 lg:pb-16 lg:pt-20">
              <div className="max-w-2xl">
                <p className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-[.22em] text-[#FF5A36]">
                  <Sparkles size={13} /> ONE HOME FOR EVERY RALLY
                </p>

                <h1 className="mt-4 text-[clamp(2.8rem,6.5vw,5.1rem)] font-black uppercase leading-[.93] tracking-[-.04em] text-white">
                  FIND YOUR COURT.
                  <br />
                  LOCK YOUR SESSION.
                </h1>

                <p className="mt-5 max-w-lg text-sm leading-6 text-white/75 sm:text-base">
                  Real-time court availability, verified coaches, and instant PromptPay
                  booking across Bangkok.
                </p>

                {/* Dual Hero Buttons */}
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleNavigate('explore')}
                    className="rounded-xl bg-[#FF5A36] px-6 py-3.5 text-xs font-extrabold text-white shadow-lg shadow-[#FF5A36]/25 transition hover:bg-[#E54724]"
                  >
                    Book a court
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigate('explore')}
                    className="rounded-xl border border-white/25 bg-black/35 px-6 py-3.5 text-xs font-extrabold text-white backdrop-blur-sm transition hover:border-white hover:bg-white/10"
                  >
                    Explore courts
                  </button>
                </div>
              </div>

              {/* BOTTOM HERO ROW: EMBEDDED WHITE SEARCH PILL + LIVE COURT SPOTLIGHT CARD */}
              <div className="mt-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
                {/* Embedded White Pill Search Bar */}
                <div className="w-full max-w-2xl">
                  <div className="grid grid-cols-1 items-center gap-2 rounded-2xl bg-white p-2 text-[#0B0B0C] shadow-2xl sm:grid-cols-[1fr_1fr_1.2fr_auto]">
                    {/* SPORT */}
                    <label className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-black/[0.03] transition cursor-pointer">
                      <Activity size={16} className="shrink-0 text-[#FF5A36]" />
                      <div className="min-w-0 flex-1">
                        <span className="block text-[9px] font-black uppercase tracking-wider text-black/45">
                          SPORT
                        </span>
                        <select
                          value={activeSport}
                          onChange={(e) => setActiveSport(e.target.value as Sport)}
                          className="w-full bg-transparent text-xs font-extrabold text-[#0B0B0C] outline-none"
                        >
                          {SPORTS_LIST.map((s) => (
                            <option key={s.name} value={s.name}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </label>

                    {/* AREA */}
                    <label className="flex items-center gap-2.5 border-t border-black/10 px-3 py-2 sm:border-l sm:border-t-0 hover:bg-black/[0.03] transition cursor-pointer">
                      <MapPin size={16} className="shrink-0 text-black/45" />
                      <div className="min-w-0 flex-1">
                        <span className="block text-[9px] font-black uppercase tracking-wider text-black/45">
                          AREA
                        </span>
                        <select
                          value={area}
                          onChange={(e) => setArea(e.target.value)}
                          className="w-full bg-transparent text-xs font-extrabold text-[#0B0B0C] outline-none"
                        >
                          <option value="Anywhere in Bangkok">All Bangkok</option>
                          <option>Phaya Thai</option>
                          <option>Sukhumvit</option>
                          <option>Chatuchak</option>
                          <option>Rama 9</option>
                          <option>Bang Na</option>
                          <option>Thong Lo</option>
                          <option>Salaya</option>
                        </select>
                      </div>
                    </label>

                    {/* DATE & TIME */}
                    <label className="flex items-center gap-2.5 border-t border-black/10 px-3 py-2 sm:border-l sm:border-t-0 hover:bg-black/[0.03] transition cursor-pointer">
                      <Calendar size={16} className="shrink-0 text-black/45" />
                      <div className="min-w-0 flex-1">
                        <span className="block text-[9px] font-black uppercase tracking-wider text-black/45">
                          DATE &amp; TIME
                        </span>
                        <select
                          value={heroTimeWindow}
                          onChange={(e) => setHeroTimeWindow(e.target.value)}
                          className="w-full bg-transparent text-xs font-extrabold text-[#0B0B0C] outline-none"
                        >
                          <option value="18:00 - 20:00">Today · 18:00 - 20:00</option>
                          <option value="20:00 - 22:00">Today · 20:00 - 22:00</option>
                          <option value="09:00 - 12:00">Tomorrow · Morning</option>
                          <option value="17:00 - 21:00">Tomorrow · Evening</option>
                        </select>
                      </div>
                    </label>

                    {/* Square Reddish-Orange Search Button */}
                    <button
                      type="button"
                      onClick={() => handleNavigate('explore')}
                      aria-label="Search courts"
                      className="grid h-11 w-full sm:w-11 place-items-center rounded-xl bg-[#FF5A36] text-white shadow-md shadow-[#FF5A36]/30 transition hover:bg-[#E54724]"
                    >
                      <Search size={18} strokeWidth={2.5} />
                    </button>
                  </div>

                  {/* Trust Badges under Search Pill */}
                  <div className="mt-3 flex flex-wrap items-center gap-5 text-[11px] font-semibold text-white/70">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-[#FF5A36]" />
                      Secure PromptPay
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Zap size={14} className="text-[#FF5A36]" />
                      Instant confirmation. Zero hassle.
                    </span>
                  </div>
                </div>

                {/* Floating Bottom-Right Live Venue Card */}
                {featuredVenue && (
                  <button
                    type="button"
                    onClick={() => handleOpenVenueModal(featuredVenue)}
                    className="group flex items-center justify-between gap-4 rounded-2xl border border-white/15 bg-black/65 px-4 py-3 text-left backdrop-blur-md transition hover:border-[#FF5A36]/70 hover:bg-black/80 lg:min-w-[290px]"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#FF5A36] shadow-[0_0_8px_#FF5A36]" />
                      <div>
                        <p className="text-xs font-extrabold text-white">
                          Available Now at {featuredVenue.name} •{' '}
                          {money(featuredVenue.price)}/hr
                        </p>
                        <p className="mt-0.5 text-[11px] text-white/60">
                          Your next rally is one booking away.
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight
                      size={16}
                      className="shrink-0 text-white/70 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#FF5A36]"
                    />
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* EXPLORE SECTION: "YOUR CITY. YOUR COURT." */}
          <section
            id="explore"
            className="bg-white dark:bg-[#0B0B0C] dark:border-t dark:border-white/10 py-14 sm:py-16 transition-colors"
          >
            <div className="mx-auto max-w-7xl px-5 lg:px-8">
              {/* Top Header Row */}
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <h2 className="text-3xl font-black tracking-[-.04em] text-[#0B0B0C] dark:text-white sm:text-4xl">
                    Your city. Your court.
                  </h2>
                  <p className="mt-1 text-xs font-medium text-black/50 dark:text-white/60">
                    {filtered.length} courts available today in Bangkok · Find your next
                    favourite.
                  </p>
                </div>

                <div className="inline-flex items-center gap-2 self-start sm:self-auto text-xs font-semibold text-black/60 dark:text-white/65">
                  <span className="h-2 w-2 rounded-full bg-[#FF5A36]" />
                  Availability updated live
                </div>
              </div>

              {/* Main Search + Dropdown Filters Row */}
              <div className="mt-6 grid gap-2.5 md:grid-cols-[1.5fr_auto_auto_auto_auto]">
                <label className="flex items-center gap-2.5 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] px-4 py-2.5 focus-within:border-[#FF5A36]">
                  <Search
                    size={16}
                    className="shrink-0 text-black/40 dark:text-white/40"
                  />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search venues or neighborhoods"
                    className="min-w-0 flex-1 bg-transparent text-xs font-medium text-[#0B0B0C] dark:text-white placeholder:text-black/40 dark:placeholder:text-white/40 outline-none"
                  />
                </label>

                {/* Sport Dropdown Pill */}
                <label className="flex items-center gap-2 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] px-3.5 py-2.5 text-xs font-bold text-[#0B0B0C] dark:text-white cursor-pointer">
                  <Activity size={14} className="text-[#FF5A36]" />
                  <select
                    value={activeSport}
                    onChange={(e) => setActiveSport(e.target.value as Sport)}
                    className="bg-transparent outline-none"
                  >
                    {SPORTS_LIST.map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Date Window Selector */}
                <label className="flex items-center gap-2 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] px-3.5 py-2.5 text-xs font-bold text-[#0B0B0C] dark:text-white cursor-pointer">
                  <Calendar size={14} className="text-black/50 dark:text-white/50" />
                  <select
                    value={heroTimeWindow}
                    onChange={(e) => setHeroTimeWindow(e.target.value)}
                    className="bg-transparent outline-none"
                  >
                    <option value="18:00 - 20:00">Today · 18:00–20:00</option>
                    <option value="20:00 - 22:00">Today · 20:00–22:00</option>
                    <option value="09:00 - 12:00">Tomorrow · 09:00–12:00</option>
                    <option value="17:00 - 21:00">Tomorrow · 17:00–21:00</option>
                  </select>
                </label>

                {/* All Filters Toggle */}
                <button
                  type="button"
                  onClick={() => setShowFilters(!showFilters)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-bold transition ${
                    showFilters
                      ? 'border-[#FF5A36] bg-[#FFF2EF] dark:bg-[#FF5A36]/15 text-[#FF5A36]'
                      : 'border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] text-[#0B0B0C] dark:text-white hover:border-black/40'
                  }`}
                >
                  <SlidersHorizontal size={14} />
                  All filters
                  <ChevronDown
                    size={13}
                    className={`transition-transform ${showFilters ? 'rotate-180' : ''}`}
                  />
                </button>

                {/* Solid Black Search CTA */}
                <button
                  type="button"
                  onClick={() => handleNavigate('explore')}
                  className="rounded-xl bg-[#0B0B0C] dark:bg-[#FF5A36] px-6 py-2.5 text-xs font-extrabold text-white transition hover:bg-black/85 dark:hover:bg-[#E54724]"
                >
                  Search
                </button>
              </div>

              {/* Quick Filter Chips + Sort Dropdown Row */}
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { label: 'Air conditioning', icon: Wind },
                    { label: 'Parking', icon: Car },
                    { label: 'Under ฿300/hr', icon: Tag },
                    { label: 'Coaching', icon: UserCheck },
                    { label: 'Favourites', icon: Heart },
                  ].map(({ label, icon: Icon }) => {
                    const active = quickTag === label;
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setQuickTag(active ? null : label)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                          active
                            ? 'border-[#FF5A36] bg-[#FF5A36] text-white'
                            : 'border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] text-black/75 dark:text-white/75 hover:border-black/40 dark:hover:border-white/35'
                        }`}
                      >
                        <Icon size={12} />
                        {label}
                      </button>
                    );
                  })}

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="btn-text-bounce ml-1 text-[11px] font-bold text-[#FF5A36] underline"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {/* Price Sort Selector */}
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] px-3 py-1.5 text-[11px] font-bold text-[#0B0B0C] dark:text-white cursor-pointer">
                  <select
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(
                        e.target.value as 'recommended' | 'price-asc' | 'price-desc'
                      )
                    }
                    className="bg-transparent outline-none"
                  >
                    <option value="price-asc">Price: low to high</option>
                    <option value="price-desc">Price: high to low</option>
                    <option value="recommended">Recommended</option>
                  </select>
                </label>
              </div>

              {/* Expandable Extra Filters Drawer */}
              {showFilters && (
                <div className="mt-3.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] p-4 space-y-3 shadow-sm animate-modal-panel">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex items-center gap-2.5 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-3.5 py-2.5 text-xs">
                      <MapPin size={15} className="text-[#FF5A36]" />
                      <select
                        value={area}
                        onChange={(e) => setArea(e.target.value)}
                        className="w-full bg-transparent font-bold text-[#0B0B0C] dark:text-white outline-none"
                      >
                        <option>Anywhere in Bangkok</option>
                        <option>Phaya Thai</option>
                        <option>Sukhumvit</option>
                        <option>Chatuchak</option>
                        <option>Rama 9</option>
                        <option>Bang Na</option>
                        <option>Thong Lo</option>
                        <option>Salaya</option>
                      </select>
                    </label>

                    <label className="flex items-center gap-2.5 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-3.5 py-2.5 text-xs">
                      <Tag size={15} className="text-[#FF5A36]" />
                      <select
                        value={maxPrice}
                        onChange={(e) => setMaxPrice(e.target.value)}
                        className="w-full bg-transparent font-bold text-[#0B0B0C] dark:text-white outline-none"
                      >
                        <option>Any price</option>
                        <option value="250">Up to ฿250 / hr</option>
                        <option value="500">Up to ฿500 / hr</option>
                        <option value="1000">Up to ฿1,000 / hr</option>
                      </select>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {SPORTS_LIST.map((s) => (
                      <button
                        key={s.name}
                        onClick={() => setActiveSport(s.name)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                          activeSport === s.name
                            ? 'bg-[#0B0B0C] dark:bg-[#FF5A36] text-white'
                            : 'bg-white dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-white border border-black/15 dark:border-white/15 hover:border-[#FF5A36]'
                        }`}
                      >
                        {s.icon} {s.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* VENUE CARDS GRID */}
              {loading ? (
                <div className="mt-12 text-center text-sm font-bold text-black/50 dark:text-white/60">
                  Loading courts from database...
                </div>
              ) : filtered.length ? (
                <div className="mt-7 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                  {filtered.map((v) => (
                    <VenueCard
                      key={v.id}
                      venue={v}
                      onSelect={() => handleOpenVenueModal(v)}
                    />
                  ))}
                </div>
              ) : (
                <div className="mt-8 rounded-2xl border border-dashed border-black/20 dark:border-white/15 bg-white dark:bg-[#141416] p-12 text-center">
                  <p className="text-3xl">🔎</p>
                  <h3 className="mt-3 text-xl font-black text-[#0B0B0C] dark:text-white">
                    No courts found
                  </h3>
                  <button
                    onClick={handleResetFilters}
                    className="mt-4 rounded-full bg-[#FF5A36] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#E54724]"
                  >
                    Reset filters
                  </button>
                </div>
              )}
            </div>
          </section>
        </>
      )}

      {/* FOOTER */}
      <footer className="border-t border-black/10 dark:border-white/10 bg-[#0B0B0C] text-white transition-colors">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-8 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <button
            className="btn-text-bounce flex items-center gap-2.5 self-start"
            onClick={() => handleNavigate()}
          >
            <span className="grid h-8 w-8 place-items-center rounded-full bg-[#FF5A36] text-white">
              <Zap size={16} fill="currentColor" />
            </span>
            <span className="text-xl font-black tracking-[-.06em] text-white">
              motion<span className="text-[#FF5A36]">.</span>
            </span>
          </button>
          <p className="text-xs text-white/50">
            © 2026 Motion. Built for the love of the game.
          </p>
        </div>
      </footer>

      {selected && (
        <VenueModal
          venue={selected}
          date={selectedDate}
          setDate={setSelectedDate}
          user={user}
          onClose={handleCloseVenueModal}
          onBookSuccess={(newBooking) => {
            setBookings((old) => [newBooking, ...old]);
            setConfirmed(newBooking);
            navigateTo(activeView, null);
          }}
        />
      )}

      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onSuccess={() => setShowAuthModal(false)}
        />
      )}

      {confirmed && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-all duration-200 ease-out ${
            isConfirmedVisible
              ? 'bg-black/60 backdrop-blur-xs opacity-100'
              : 'bg-black/0 backdrop-blur-none opacity-0'
          }`}
          onClick={closeConfirmedModal}
        >
          <div
            className={`w-full max-w-md rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] p-7 sm:p-9 shadow-2xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isConfirmedVisible
                ? 'translate-y-0 scale-100 opacity-100'
                : 'translate-y-4 scale-95 opacity-0'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[#FF5A36] text-white">
              <Check size={30} strokeWidth={3} />
            </div>

            <h2 className="mt-4 text-3xl font-black tracking-tight text-[#0B0B0C] dark:text-white">
              You&apos;re in. Game on!
            </h2>

            <div className="mt-4 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0B0B0C] p-4 text-sm space-y-2">
              <div className="flex justify-between items-start">
                <div>
                  <p className="font-extrabold text-[#0B0B0C] dark:text-white">
                    {confirmed.venue}
                  </p>
                  <p className="text-xs text-black/50 dark:text-white/60 mt-0.5">
                    {confirmed.date} · {confirmed.time}
                  </p>
                </div>
                <p className="font-black text-[#0B0B0C] dark:text-white">
                  {money(confirmed.price)}
                </p>
              </div>

              {(user || (confirmed.pointsEarned && confirmed.pointsEarned > 0)) && (
                <div className="flex items-center justify-between border-t border-black/10 dark:border-white/10 pt-2 text-xs font-bold text-[#FF5A36]">
                  <span>⚡ Points Earned:</span>
                  <span className="rounded-full bg-[#FF5A36] px-2.5 py-0.5 font-black text-white">
                    +{confirmed.pointsEarned || Math.floor(confirmed.price / 10)} PTS
                  </span>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-col gap-2">
              <button
                onClick={() => {
                  const matchedVenue = venues.find(
                    (v) => v.name.toLowerCase() === confirmed.venue.toLowerCase()
                  );
                  setLobbyPrefill({
                    venueId: matchedVenue ? String(matchedVenue.id) : undefined,
                    venueName: confirmed.venue,
                    sport: confirmed.sport,
                    area: matchedVenue?.area || 'Sukhumvit',
                    date: confirmed.date,
                    timeSlot: confirmed.time,
                  });
                  setConfirmed(null);
                  handleFindPlayersOpen();
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FF5A36] py-3 text-sm font-black text-white transition hover:bg-[#E54724]"
              >
                <Users size={16} /> Post to Find Players to fill spots
              </button>

              <button
                onClick={() => {
                  setConfirmed(null);
                  handleBookingsOpen();
                }}
                className="w-full rounded-full bg-[#0B0B0C] dark:bg-white/10 py-3 text-sm font-bold text-white transition hover:opacity-90"
              >
                View my bookings
              </button>

              <button
                onClick={closeConfirmedModal}
                className="w-full rounded-full border border-black/15 dark:border-white/15 bg-transparent py-2.5 text-xs font-bold text-black/65 dark:text-white/70 transition hover:bg-black/5 dark:hover:bg-white/10 hover:text-black dark:hover:text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}