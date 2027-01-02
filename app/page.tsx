'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Award,
  Building2,
  Calendar,
  Car,
  Check,
  ChevronDown,
  Clock,
  Crosshair,
  Heart,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  Trophy,
  UserCheck,
  Users,
  Wind,
  Zap,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { authLink, supabase } from '@/lib/supabase';
import { venueService } from '@/lib/services/venueService';
import type { CancelItem } from '@/lib/courtBookings';
import { bookingService, type Booking } from '@/lib/services/bookingService';
import { profileService, type UserProfile } from '@/lib/services/profileService';
import { SPORTS_LIST, DEFAULT_VENUE_IMAGE, resolveVenueImage } from '@/lib/constants';
import {
  TIME_WINDOWS,
  bangkokNow,
  getVenueSlots,
  getWindowSlots,
  venueHasSport,
  type TimeWindow,
} from '@/lib/slots';
import { useBangkokNow } from '@/hooks/useBangkokNow';
import { useBrowserHistorySync } from '@/hooks/useBrowserHistoryState';
import type { Sport, Venue } from '@/lib/data';
import {
  BANGKOK_DEFAULT,
  ensureLeaflet,
  getImmediateVenueCoords,
  resolveVenueCoords,
  type LatLng,
} from '@/lib/venueCoords';

import Navbar from '@/components/Navbar';
import AuthModal from '@/components/AuthModal';
import VenueModal from '@/components/VenueModal';
import UserBookingsView from '@/components/UserBookingsView';
import Dashboard from '@/components/Dashboard';
import PartnerOnboardingView from '@/components/PartnerOnboardingView';
import MotionAdminCenter from '@/components/MotionAdminCenter';
import ProfileView from '@/components/ProfileView';
import MessagesView from '@/components/MessagesView';
import PlayerProfileView from '@/components/PlayerProfileView';
import FindCoaches from '@/components/FindCoaches';
import MotionFeed, { type LobbyDraftPrefill } from '@/components/MotionFeed';
import MotionSelect from '@/components/MotionSelect';
import { partnerService } from '@/lib/services/partnerService';

const money = (n?: number | null) => {
  const val = Number(n);
  return `฿${isNaN(val) ? 0 : val.toLocaleString('en-US')}`;
};

// Filter values stay in English to match the database; only the labels are translated.
const AREAS = [
  'Phaya Thai',
  'Sukhumvit',
  'Chatuchak',
  'Rama 9',
  'Bang Na',
  'Thong Lo',
  'Salaya',
] as const;

type ActiveView =
  | 'home'
  | 'coaches'
  | 'find-players'
  | 'player'
  | 'messages'
  | 'profile'
  | 'bookings'
  | 'venue-admin'
  | 'partner-onboarding'
  | 'motion-admin';

const VALID_VIEWS: ActiveView[] = [
  'home',
  'coaches',
  'find-players',
  'player',
  'messages',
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
  const { t, tData, tBooking, tDate, language } = useLanguage();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isChoosingPassword, setIsChoosingPassword] = useState(false);
  useEffect(() => {
    if (!authLink.isAuthLink) return;
    // Once used, take the session or error out of the address bar, so it can't be
    // shared by copying the link or used again by a refresh
    supabase.auth.getSession().then(() => {
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search
      );
    });
    if (authLink.isPasswordReset || authLink.error) {
      setIsChoosingPassword(authLink.isPasswordReset);
      setShowAuthModal(true);
    }
  }, []);
  const closeAuthModal = () => {
    setShowAuthModal(false);
    setIsChoosingPassword(false);
    authLink.error = null;
  };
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
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('any');
  const [windowBookings, setWindowBookings] = useState<Record<string, Record<string, number>>>({});
  const now = useBangkokNow();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [quickTag, setQuickTag] = useState<string | null>(null);
  const [favoriteVenueIds, setFavoriteVenueIds] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'recommended' | 'price-asc' | 'price-desc'>(
    'price-asc'
  );

  // Split-screen Map & Exact Coordinates State
  const [focusedVenueId, setFocusedVenueId] = useState<string | null>(null);
  const [resolvedCoordsMap, setResolvedCoordsMap] = useState<Record<string, LatLng>>({});
  const [deviceCoords, setDeviceCoords] = useState<LatLng | null>(null);
  const [mapBoundsFilter, setMapBoundsFilter] = useState<{
    north: number;
    south: number;
    east: number;
    west: number;
  } | null>(null);
  const [mapMoved, setMapMoved] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);
  const userMarkerRef = useRef<any>(null);

  const [selected, setSelected] = useState<Venue | null>(null);
  const [selectedDate, setSelectedDate] = useState(() => bangkokNow().date);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [confirmed, setConfirmed] = useState<Booking | null>(null);
  const [isConfirmedVisible, setIsConfirmedVisible] = useState(false);
  const [lobbyPrefill, setLobbyPrefill] = useState<LobbyDraftPrefill | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>(getInitialView);
  const [partnerMode, setPartnerMode] = useState<
    'venue_form' | 'coach_form' | 'apply_venue'
  >(getInitialPartnerMode);
  // Whose profile the 'player' view (or chat the 'messages' view) shows, and the feed search to return to
  const [viewedPlayerId, setViewedPlayerId] = useState<string | null>(() =>
    typeof window === 'undefined'
      ? null
      : new URLSearchParams(window.location.search).get('player')
  );
  const [feedSearch, setFeedSearch] = useState('');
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

  const handleToggleFavorite = useCallback((venueId: string) => {
    setFavoriteVenueIds((prev) => {
      const next = prev.includes(venueId)
        ? prev.filter((id) => id !== venueId)
        : [...prev, venueId];
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(
          'motion_favorite_venues',
          JSON.stringify(next)
        );
      }
      return next;
    });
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

  const { navigateTo, goBack } = useBrowserHistorySync({
    activeView,
    setActiveView: handleSetActiveView,
    selectedVenueId: selected?.id || null,
    onRestoreVenueById: restoreVenueById,
    onRestorePlayerId: setViewedPlayerId,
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
    setFeedSearch('');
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

  // Resolve exact coordinates for venues in the background using the shared VenueModal pipeline
  useEffect(() => {
    if (!venues.length) return;
    let cancelled = false;

    const hydrateExactCoords = async () => {
      for (const v of venues) {
        if (cancelled) return;
        const id = String(v.id);
        const exact = await resolveVenueCoords(v as any);
        if (!cancelled && exact) {
          setResolvedCoordsMap((prev) => {
            const existing = prev[id];
            if (existing && existing.lat === exact.lat && existing.lng === exact.lng) {
              return prev;
            }
            return { ...prev, [id]: exact };
          });
        }
      }
    };

    hydrateExactCoords();
    return () => {
      cancelled = true;
    };
  }, [venues]);

  const handleCancelBooking = async (id: string) => {
    setBookings((old) =>
      old.map((b) => (b.id === id ? { ...b, status: 'Cancelled' } : b))
    );
    if (await bookingService.cancel(id)) return;
    setBookings((old) =>
      old.map((b) => (b.id === id ? { ...b, status: 'Confirmed' } : b))
    );
    window.alert(
      t("This booking couldn't be cancelled. Sign in with the email you booked with, or contact the venue.")
    );
  };

  const reloadBookings = async () => {
    if (user?.email) setBookings(await bookingService.getByUserEmail(user.email));
  };

  const handleCancelRequest = async (items: CancelItem[]) => {
    const isSent = await bookingService.requestCancel(items, language);
    await reloadBookings();
    return isSent;
  };

  const handleResetFilters = () => {
    setActiveSport('All sports');
    setQuery('');
    setArea('Anywhere in Bangkok');
    setMaxPrice('Any price');
    setQuickTag(null);
    setMapBoundsFilter(null);
    setTimeWindow('any');
  };

  const windowSlots = useMemo(() => getWindowSlots(timeWindow, now), [timeWindow, now]);
  const windowDate = windowSlots?.date;

  // Hide "today" choices once every hour in them has started. The page is
  // pre-built, so wait until it is on screen before using the clock.
  const timeWindowOptions = (Object.keys(TIME_WINDOWS) as TimeWindow[]).filter(
    (key) => !mounted || key === 'any' || getWindowSlots(key, now)!.slots.length > 0
  );
  const timeWindowLabel = (key: TimeWindow) => {
    const w = TIME_WINDOWS[key];
    if (!w) return t('Any time');
    const hour = (h: number) => `${String(h).padStart(2, '0')}:00`;
    return `${t(w.day === 0 ? 'Today' : 'Tomorrow')} · ${hour(w.from)}–${hour(w.to)}`;
  };

  useEffect(() => {
    if (windowSlots && windowSlots.slots.length === 0) setTimeWindow('any');
  }, [windowSlots]);

  // Open the booking window on the chosen day
  useEffect(() => {
    setSelectedDate(windowDate ?? bangkokNow().date);
  }, [windowDate]);

  // Look up which venues are already full on the chosen day
  useEffect(() => {
    setWindowBookings({});
    if (!windowDate) return;
    let cancelled = false;
    bookingService.getOccupiedSlotsByVenue(windowDate).then((counts) => {
      if (!cancelled) setWindowBookings(counts);
    });
    return () => {
      cancelled = true;
    };
  }, [windowDate, bookings]);

  const hasActiveFilters =
    timeWindow !== 'any' ||
    activeSport !== 'All sports' ||
    query.trim() !== '' ||
    area !== 'Anywhere in Bangkok' ||
    maxPrice !== 'Any price' ||
    quickTag !== null ||
    mapBoundsFilter !== null;

  const filtered = useMemo(() => {
    const matches = venues.filter((v) => {
      const sportMatch = activeSport === 'All sports' || venueHasSport(v, activeSport);
      const q = query.trim().toLowerCase();

      const facilitiesList = Array.isArray(v.facilities) ? v.facilities.join(' ') : '';
      const haystack =
        `${v.name || ''} ${v.sport || ''} ${v.area || ''} ${facilitiesList}`.toLowerCase();

      // Let people search in the displayed language as well as English
      const localized = `${tData(v.sport)} ${tData(v.area)}`.toLowerCase();
      const queryMatch = !q || haystack.includes(q) || localized.includes(q);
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

      // At least one hour in the chosen window must be open and not fully booked
      const booked = windowBookings[String(v.id)] || {};
      const timeMatch =
        !windowSlots ||
        getVenueSlots(v).some(
          (slot) =>
            windowSlots.slots.includes(slot) && (booked[slot] || 0) < (v.total_courts || 4)
        );

      return (
        sportMatch && queryMatch && areaMatch && priceMatch && quickTagMatch && timeMatch
      );
    });

    if (sortBy === 'price-asc') {
      return [...matches].sort((a, b) => (a.price || 0) - (b.price || 0));
    }
    if (sortBy === 'price-desc') {
      return [...matches].sort((a, b) => (b.price || 0) - (a.price || 0));
    }
    return matches;
  }, [venues, activeSport, query, area, maxPrice, quickTag, favoriteVenueIds, sortBy, tData, windowSlots, windowBookings]);

  // Attach exact resolved coordinates (falling back immediately to DB/URL/area coords)
  const mappedVenues = useMemo(() => {
    const withCoords = filtered.map((v, idx) => {
      const exact = resolvedCoordsMap[String(v.id)];
      const coords = exact ?? getImmediateVenueCoords(v, idx);
      return { venue: v, coords };
    });

    if (!mapBoundsFilter) return withCoords;
    return withCoords.filter(
      ({ coords }) =>
        coords.lat <= mapBoundsFilter.north &&
        coords.lat >= mapBoundsFilter.south &&
        coords.lng <= mapBoundsFilter.east &&
        coords.lng >= mapBoundsFilter.west
    );
  }, [filtered, resolvedCoordsMap, mapBoundsFilter]);

  const focusedItem = useMemo(() => {
    if (!mappedVenues.length) return null;
    return (
      mappedVenues.find((m) => String(m.venue.id) === String(focusedVenueId)) ||
      mappedVenues[0]
    );
  }, [mappedVenues, focusedVenueId]);

  useEffect(() => {
    if (!mappedVenues.length) {
      setFocusedVenueId(null);
      return;
    }
    const stillVisible = mappedVenues.some(
      (m) => String(m.venue.id) === String(focusedVenueId)
    );
    if (!stillVisible) {
      setFocusedVenueId(String(mappedVenues[0].venue.id));
    }
  }, [mappedVenues, focusedVenueId]);

  // Initialize Leaflet interactive map centered on the current device's location
  useEffect(() => {
    if (activeView !== 'home' || loading) return;
    let cancelled = false;

    ensureLeaflet()
      .then((L) => {
        if (cancelled || !L || !mapContainerRef.current || mapInstanceRef.current) {
          return;
        }

        const map = L.map(mapContainerRef.current, {
          center: [BANGKOK_DEFAULT.lat, BANGKOK_DEFAULT.lng],
          zoom: 12,
          zoomControl: false,
          attributionControl: true,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(map);

        const layer = L.layerGroup().addTo(map);

        map.on('dragend zoomend', () => {
          setMapMoved(true);
        });

        mapInstanceRef.current = map;
        markersLayerRef.current = layer;
        setMapReady(true);

        if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              if (cancelled || !mapInstanceRef.current) return;
              const coords: LatLng = {
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
              };
              setDeviceCoords(coords);
              mapInstanceRef.current.setView([coords.lat, coords.lng], 13, {
                animate: true,
              });
            },
            () => {
              // Keep Bangkok center if geolocation is denied/unavailable
            },
            { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
          );
        }
      })
      .catch((err) => console.error('Map load error:', err));

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markersLayerRef.current = null;
        userMarkerRef.current = null;
        setMapReady(false);
      }
    };
  }, [activeView, loading]);

  // Render current device location dot
  useEffect(() => {
    const L = (window as any).L;
    const map = mapInstanceRef.current;
    if (!mapReady || !L || !map || !deviceCoords) return;

    if (userMarkerRef.current) userMarkerRef.current.remove();

    const deviceIcon = L.divIcon({
      className: 'motion-device-location',
      html: `
        <div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;">
          <span style="position:absolute;inset:-6px;border-radius:9999px;background:rgba(255,90,54,0.24);"></span>
          <span style="width:13px;height:13px;border-radius:9999px;background:#FF5A36;border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></span>
        </div>
      `,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });

    userMarkerRef.current = L.marker([deviceCoords.lat, deviceCoords.lng], {
      icon: deviceIcon,
      zIndexOffset: 900,
    })
      .addTo(map)
      .bindTooltip(t('You are here'), { direction: 'top', offset: [0, -8] });
  }, [mapReady, deviceCoords, t]);

  // Render venue price pins and pinpoint the selected venue
  useEffect(() => {
    const L = (window as any).L;
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!mapReady || !L || !map || !layer) return;

    layer.clearLayers();

    mappedVenues.forEach(({ venue, coords }) => {
      const isFocused = String(venue.id) === String(focusedItem?.venue.id);
      const priceText = money(venue.price);

      const pillHtml = isFocused
        ? `<div style="
            position:relative;display:inline-flex;align-items:center;gap:4px;
            background:#FF5A36;color:#FFFFFF;
            border:2px solid #0B0B0C;
            border-radius:9999px;padding:5px 12px;
            font-size:11px;font-weight:900;letter-spacing:-0.02em;
            box-shadow:0 8px 20px rgba(255,90,54,0.45);
            white-space:nowrap;cursor:pointer;transform:scale(1.08);
          ">⚡ ${priceText}</div>`
        : `<div style="
            display:inline-flex;align-items:center;
            background:#FFFFFF;color:#0B0B0C;
            border:1px solid rgba(11,11,12,0.18);
            border-radius:9999px;padding:4px 10px;
            font-size:11px;font-weight:800;letter-spacing:-0.02em;
            box-shadow:0 3px 10px rgba(0,0,0,0.12);
            white-space:nowrap;cursor:pointer;
          ">${priceText}</div>`;

      const icon = L.divIcon({
        className: 'motion-venue-pin',
        html: pillHtml,
        iconSize: [76, 30],
        iconAnchor: [38, 15],
      });

      const marker = L.marker([coords.lat, coords.lng], {
        icon,
        zIndexOffset: isFocused ? 850 : 100,
      });

      marker.on('click', () => {
        setFocusedVenueId(String(venue.id));
        map.flyTo([coords.lat, coords.lng], Math.max(map.getZoom(), 14), {
          animate: true,
          duration: 0.65,
        });
      });

      marker.addTo(layer);
    });
  }, [mapReady, mappedVenues, focusedItem?.venue.id]);

  useEffect(() => {
    if (mapInstanceRef.current) {
      setTimeout(() => mapInstanceRef.current?.invalidateSize(), 150);
    }
  }, [mapExpanded]);

  // Clicking a venue on the left pinpoints it and smoothly pans/zooms the map directly to it
  const handlePinpointVenueOnMap = async (venue: Venue, coords: LatLng) => {
    setFocusedVenueId(String(venue.id));

    let target = coords;
    const exact = await resolveVenueCoords(venue as any);
    if (exact) {
      target = exact;
      setResolvedCoordsMap((prev) => ({ ...prev, [String(venue.id)]: exact }));
    }

    if (mapInstanceRef.current) {
      const targetZoom = Math.max(mapInstanceRef.current.getZoom(), 15);
      mapInstanceRef.current.flyTo([target.lat, target.lng], targetZoom, {
        animate: true,
        duration: 0.65,
      });
    }
  };

  const handleSearchThisArea = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const b = map.getBounds();
    setMapBoundsFilter({
      north: b.getNorth(),
      south: b.getSouth(),
      east: b.getEast(),
      west: b.getWest(),
    });
    setMapMoved(false);
  };

  const handleRecenterDevice = () => {
    if (deviceCoords && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([deviceCoords.lat, deviceCoords.lng], 13, {
        animate: true,
        duration: 0.65,
      });
      return;
    }
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition((pos) => {
        const coords: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setDeviceCoords(coords);
        mapInstanceRef.current?.flyTo([coords.lat, coords.lng], 13, {
          animate: true,
          duration: 0.65,
        });
      });
    }
  };

  const featuredVenue = useMemo(() => {
    if (!venues.length) return null;
    return (
      venues.find((v) => v.name?.toLowerCase().includes('winner')) || venues[0]
    );
  }, [venues]);

  const handleForVenuesOpen = () => {
    setPartnerMode('venue_form');
    navigateTo('partner-onboarding', null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleForCoachesOpen = () => {
    setPartnerMode('coach_form');
    navigateTo('partner-onboarding', null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const handleOpenPlayer = (playerId?: string) => {
    if (!playerId || playerId === user?.id) {
      handleProfileOpen();
      return;
    }
    navigateTo('player', null, playerId);
    window.scrollTo({ top: 0 });
  };

  const handleOpenMessages = (playerId: string | null = null) => {
    navigateTo('messages', null, playerId);
    window.scrollTo({ top: 0 });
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
          <span>{t('FIND YOUR COURT. BOOK YOUR COACH.')}</span>
          <span className="mx-2 text-[#FF5A36]">✳</span>
          <span>{t('120+ VENUES ACROSS BANGKOK')}</span>
          <button
            type="button"
            onClick={() => handleNavigate('explore')}
            className="btn-text-bounce ml-2.5 inline-flex items-center gap-0.5 font-extrabold text-[#FF5A36] hover:text-[#ff7b5e]"
          >
            {t('Explore the city')} <ArrowUpRight size={12} />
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
          onOpenFriendProfile={handleOpenPlayer}
          onMessagesOpen={() => handleOpenMessages()}
          onBookingsOpen={handleBookingsOpen}
          onForVenuesOpen={handleForVenuesOpen}
          onForCoachesOpen={handleForCoachesOpen}
          onApplyToVenueOpen={handleApplyToVenueOpen}
          onVenueAdminOpen={handleVenueAdminAccess}
          onMotionAdminOpen={handleMotionAdminOpen}
          onSetPasswordOpen={() => {
            setIsChoosingPassword(true);
            setShowAuthModal(true);
          }}
          onAuthModalOpen={() => setShowAuthModal(true)}
        />
      </div>

      {/* RENDER ACTIVE VIEW BASED ON SYNCED VIEW STATE */}
      {activeView === 'player' && user && viewedPlayerId ? (
        <PlayerProfileView
          key={viewedPlayerId}
          playerId={viewedPlayerId}
          currentUserId={user.id}
          onBack={() => navigateTo('find-players', null)}
          onOpenProfile={handleOpenPlayer}
          onMessage={() => handleOpenMessages(viewedPlayerId)}
        />
      ) : activeView === 'messages' && user ? (
        <MessagesView
          currentUserId={user.id}
          partnerId={viewedPlayerId}
          onSelectPartner={handleOpenMessages}
          onBack={() => goBack('messages')}
          onOpenProfile={handleOpenPlayer}
          onFindPlayers={handleFindPlayersOpen}
        />
      ) : ['find-players', 'player', 'messages'].includes(activeView) ? (
        // A player or messages link opened while signed out lands on the feed's sign-in gate
        <MotionFeed
          user={user}
          profile={profile}
          authLoading={authLoading}
          venues={venues}
          searchQuery={feedSearch}
          onSearchQueryChange={setFeedSearch}
          prefillLobby={lobbyPrefill}
          onClearPrefill={() => setLobbyPrefill(null)}
          onBack={() => resetViews(true)}
          onAuthModalOpen={() => setShowAuthModal(true)}
          onOpenVenue={(v) => handleOpenVenueModal(v)}
          onOpenProfile={handleOpenPlayer}
        />
      ) : activeView === 'coaches' ? (
        <FindCoaches
          venues={venues}
          onBack={() => resetViews(true)}
          onApplyCoachOpen={handleForCoachesOpen}
        />
      ) : activeView === 'profile' ? (
        authLoading ? (
          <div className="mx-auto min-h-[70vh] max-w-4xl px-5 py-16 text-center text-sm font-bold text-black/50 dark:text-white/60">
            {t('Loading profile...')}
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
          onOpenProfile={handleOpenPlayer}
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
          venues={venues}
          onBack={() => resetViews(true)}
          onRequestCancel={handleCancelRequest}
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
          {/* 1. FULL-BLEED DARK CINEMATIC HERO */}
          <section className="relative bg-[#0B0B0C] text-white">
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <img
                src={DEFAULT_VENUE_IMAGE}
                alt={t('Badminton player on court')}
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
            </div>

            <div className="relative z-10 mx-auto max-w-7xl px-5 pb-12 pt-12 sm:pt-16 lg:px-8 lg:pb-16 lg:pt-20">
              <div className="max-w-2xl">
                <p className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-[.22em] text-[#FF5A36]">
                  <Sparkles size={13} /> {t('ONE HOME FOR EVERY RALLY')}
                </p>

                <h1 className="mt-4 text-[clamp(2.8rem,6.5vw,5.1rem)] font-black uppercase leading-[.93] tracking-[-.04em] text-white">
                  {t("WHAT'S THE MOVE?")}
                  <br />
                  {t("IT'S MOTION.")}
                </h1>

                <p className="mt-5 max-w-lg text-sm leading-6 text-white/75 sm:text-base">
                  {t('Real-time court availability, verified coaches, and instant PromptPay booking across Bangkok.')}
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleNavigate('explore')}
                    className="rounded-xl bg-[#FF5A36] px-6 py-3.5 text-xs font-extrabold text-white shadow-lg shadow-[#FF5A36]/25 transition hover:bg-[#E54724]"
                  >
                    {t('Book a court')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigate('explore')}
                    className="rounded-xl border border-white/25 bg-black/35 px-6 py-3.5 text-xs font-extrabold text-white backdrop-blur-sm transition hover:border-white hover:bg-white/10"
                  >
                    {t('Explore courts')}
                  </button>
                </div>
              </div>

              {/* BOTTOM HERO ROW: EMBEDDED WHITE SEARCH PILL + LIVE COURT SPOTLIGHT */}
              <div className="mt-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
                <div className="w-full max-w-2xl">
                  <div className="grid grid-cols-1 items-center gap-2 rounded-2xl bg-white p-2 text-[#0B0B0C] shadow-2xl sm:grid-cols-[1fr_1fr_1.2fr_auto]">
                    <div className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-black/[0.03] transition">
                      <Activity size={16} className="shrink-0 text-[#FF5A36]" />
                      <div className="min-w-0 flex-1">
                        <span className="block text-[9px] font-black uppercase tracking-wider text-black/45">
                          {t('SPORT')}
                        </span>
                        <MotionSelect
                          fullWidth
                          value={activeSport}
                          onChange={(val) => setActiveSport(val as Sport)}
                          options={SPORTS_LIST.map((s) => ({
                            value: s.name,
                            label: tData(s.name),
                          }))}
                          buttonClassName="!border-0 !bg-transparent !px-0 !py-0.5 !text-xs !font-extrabold !text-[#0B0B0C] !ring-0"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 border-t border-black/10 px-3 py-2 sm:border-l sm:border-t-0 hover:bg-black/[0.03] transition">
                      <MapPin size={16} className="shrink-0 text-black/45" />
                      <div className="min-w-0 flex-1">
                        <span className="block text-[9px] font-black uppercase tracking-wider text-black/45">
                          {t('AREA')}
                        </span>
                        <MotionSelect
                          fullWidth
                          value={area}
                          onChange={setArea}
                          options={[
                            { value: 'Anywhere in Bangkok', label: t('All Bangkok') },
                            ...AREAS.map((a) => ({ value: a, label: t(a) })),
                          ]}
                          buttonClassName="!border-0 !bg-transparent !px-0 !py-0.5 !text-xs !font-extrabold !text-[#0B0B0C] !ring-0"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 border-t border-black/10 px-3 py-2 sm:border-l sm:border-t-0 hover:bg-black/[0.03] transition">
                      <Calendar size={16} className="shrink-0 text-black/45" />
                      <div className="min-w-0 flex-1">
                        <span className="block text-[9px] font-black uppercase tracking-wider text-black/45">
                          {t('DATE & TIME')}
                        </span>
                        <MotionSelect
                          fullWidth
                          value={timeWindow}
                          onChange={(val) => setTimeWindow(val as TimeWindow)}
                          options={timeWindowOptions.map((key) => ({
                            value: key,
                            label: timeWindowLabel(key),
                          }))}
                          buttonClassName="!border-0 !bg-transparent !px-0 !py-0.5 !text-xs !font-extrabold !text-[#0B0B0C] !ring-0"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleNavigate('explore')}
                      aria-label={t('Search courts')}
                      className="grid h-11 w-full sm:w-11 place-items-center rounded-xl bg-[#FF5A36] text-white shadow-md shadow-[#FF5A36]/30 transition hover:bg-[#E54724]"
                    >
                      <Search size={18} strokeWidth={2.5} />
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-5 text-[11px] font-semibold text-white/70">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-[#FF5A36]" />
                      {t('Secure PromptPay')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Zap size={14} className="text-[#FF5A36]" />
                      {t('Instant confirmation. Zero hassle.')}
                    </span>
                  </div>
                </div>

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
                          {t('Available Now at {name}', { name: featuredVenue.name })} •{' '}
                          {t('{price}/hr', { price: money(featuredVenue.price) })}
                        </p>
                        <p className="mt-0.5 text-[11px] text-white/60">
                          {t('Your next rally is one booking away.')}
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

          {/* 2. EXPLORE SECTION: "YOUR CITY. YOUR COURT." + SPLIT LIST & INTERACTIVE MAP */}
          <section
            id="explore"
            className="bg-white dark:bg-[#0B0B0C] dark:border-t dark:border-white/10 py-14 sm:py-16 transition-colors"
          >
            <div className="mx-auto max-w-7xl px-5 lg:px-8">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <h2 className="text-3xl font-black tracking-[-.04em] text-[#0B0B0C] dark:text-white sm:text-4xl">
                    {t('Your city. Your court.')}
                  </h2>
                  <p className="mt-1 text-xs font-medium text-black/50 dark:text-white/60">
                    {timeWindow === 'any'
                      ? t('{n} venues in Bangkok · Find your next favourite.', {
                          n: mappedVenues.length,
                        })
                      : t('{n} venues free at this time', { n: mappedVenues.length })}
                  </p>
                </div>

                <div className="inline-flex items-center gap-2 self-start sm:self-auto text-xs font-semibold text-black/60 dark:text-white/65">
                  <span className="h-2 w-2 rounded-full bg-[#FF5A36]" />
                  {t('Availability updated live')}
                </div>
              </div>

              {/* Search + Dropdown Filters Row */}
              <div className="mt-6 grid gap-2.5 md:grid-cols-[1.5fr_auto_auto_auto_auto]">
                <label className="flex items-center gap-2.5 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] px-4 py-2.5 focus-within:border-[#FF5A36]">
                  <Search
                    size={16}
                    className="shrink-0 text-black/40 dark:text-white/40"
                  />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('Search venues or neighborhoods')}
                    className="min-w-0 flex-1 bg-transparent text-xs font-medium text-[#0B0B0C] dark:text-white placeholder:text-black/40 dark:placeholder:text-white/40 outline-none"
                  />
                </label>

                <div className="flex items-center gap-2 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] px-3.5 py-2 text-xs font-bold text-[#0B0B0C] dark:text-white">
                  <Activity size={14} className="shrink-0 text-[#FF5A36]" />
                  <MotionSelect
                    value={activeSport}
                    onChange={(val) => setActiveSport(val as Sport)}
                    options={SPORTS_LIST.map((s) => ({
                      value: s.name,
                      label: tData(s.name),
                    }))}
                    buttonClassName="!border-0 !bg-transparent !px-0 !py-0.5 !ring-0"
                  />
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] px-3.5 py-2 text-xs font-bold text-[#0B0B0C] dark:text-white">
                  <Calendar size={14} className="shrink-0 text-black/50 dark:text-white/50" />
                  <MotionSelect
                    value={timeWindow}
                    onChange={(val) => setTimeWindow(val as TimeWindow)}
                    options={timeWindowOptions.map((key) => ({
                      value: key,
                      label: timeWindowLabel(key),
                    }))}
                    buttonClassName="!border-0 !bg-transparent !px-0 !py-0.5 !ring-0"
                  />
                </div>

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
                  {t('All filters')}
                  <ChevronDown
                    size={13}
                    className={`transition-transform ${showFilters ? 'rotate-180' : ''}`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate('explore')}
                  className="rounded-xl bg-[#0B0B0C] dark:bg-[#FF5A36] px-6 py-2.5 text-xs font-extrabold text-white transition hover:bg-black/85 dark:hover:bg-[#E54724]"
                >
                  {t('Search')}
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
                        {tData(label)}
                      </button>
                    );
                  })}

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="btn-text-bounce ml-1 text-[11px] font-bold text-[#FF5A36] underline"
                    >
                      {t('Clear all')}
                    </button>
                  )}
                </div>

                <MotionSelect
                  value={sortBy}
                  onChange={(val) =>
                    setSortBy(val as 'recommended' | 'price-asc' | 'price-desc')
                  }
                  options={[
                    { value: 'price-asc', label: t('Price: low to high') },
                    { value: 'price-desc', label: t('Price: high to low') },
                    { value: 'recommended', label: t('Recommended') },
                  ]}
                  buttonClassName="!rounded-xl !border-black/15 dark:!border-white/15 !bg-white dark:!bg-[#141416] !py-1.5 !text-[11px]"
                />
              </div>

              {/* Expandable Extra Filters Drawer */}
              {showFilters && (
                <div className="mt-3.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] p-4 space-y-3 shadow-sm animate-modal-panel">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex items-center gap-2.5 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-3.5 py-2 text-xs">
                      <MapPin size={15} className="shrink-0 text-[#FF5A36]" />
                      <MotionSelect
                        fullWidth
                        value={area}
                        onChange={setArea}
                        options={[
                          { value: 'Anywhere in Bangkok', label: t('Anywhere in Bangkok') },
                          ...AREAS.map((a) => ({ value: a, label: t(a) })),
                        ]}
                        buttonClassName="!border-0 !bg-transparent !px-0 !py-0.5 !ring-0"
                      />
                    </div>

                    <div className="flex items-center gap-2.5 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-3.5 py-2 text-xs">
                      <Tag size={15} className="shrink-0 text-[#FF5A36]" />
                      <MotionSelect
                        fullWidth
                        value={maxPrice}
                        onChange={setMaxPrice}
                        options={[
                          { value: 'Any price', label: t('Any price') },
                          { value: '250', label: t('Up to {price} / hr', { price: '฿250' }) },
                          { value: '500', label: t('Up to {price} / hr', { price: '฿500' }) },
                          { value: '1000', label: t('Up to {price} / hr', { price: '฿1,000' }) },
                        ]}
                        buttonClassName="!border-0 !bg-transparent !px-0 !py-0.5 !ring-0"
                      />
                    </div>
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
                        {s.icon} {tData(s.name)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* SPLIT-SCREEN FIGMA LAYOUT: VENUES LIST (LEFT) + INTERACTIVE MAP (RIGHT) */}
              {loading ? (
                <div className="mt-12 text-center text-sm font-bold text-black/50 dark:text-white/60">
                  {t('Loading courts from database...')}
                </div>
              ) : (
                <div
                  className={`mt-7 grid gap-5 ${
                    mapExpanded
                      ? 'grid-cols-1'
                      : 'grid-cols-1 lg:grid-cols-[440px_1fr] xl:grid-cols-[480px_1fr]'
                  }`}
                >
                  {/* LEFT COLUMN: VENUES IN THIS AREA */}
                  {!mapExpanded && (
                    <div className="flex flex-col">
                      <div className="flex items-baseline justify-between">
                        <div>
                          <h3 className="text-base font-black tracking-tight text-[#0B0B0C] dark:text-white">
                            {t('Venues in this area')}
                          </h3>
                          <p className="mt-0.5 text-[11px] font-medium text-black/50 dark:text-white/55">
                            {t('{n} venues shown · Hourly rates in THB', { n: mappedVenues.length })}
                          </p>
                        </div>

                        {mapBoundsFilter && (
                          <button
                            type="button"
                            onClick={() => setMapBoundsFilter(null)}
                            className="btn-text-bounce text-[11px] font-bold text-[#FF5A36] underline"
                          >
                            {t('Show all areas')}
                          </button>
                        )}
                      </div>

                      {mappedVenues.length === 0 ? (
                        <div className="mt-4 rounded-2xl border border-dashed border-black/20 dark:border-white/15 bg-white dark:bg-[#141416] p-10 text-center">
                          <p className="text-2xl">🔎</p>
                          <h4 className="mt-2 text-base font-black text-[#0B0B0C] dark:text-white">
                            {t('No courts found')}
                          </h4>
                          <button
                            type="button"
                            onClick={handleResetFilters}
                            className="mt-4 rounded-full bg-[#FF5A36] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#E54724]"
                          >
                            {t('Reset filters')}
                          </button>
                        </div>
                      ) : (
                        <div className="mt-3.5 max-h-[620px] space-y-3 overflow-y-auto pr-1">
                          {mappedVenues.map(({ venue, coords }) => {
                            const isFocused =
                              String(venue.id) === String(focusedItem?.venue.id);
                            const isFav = favoriteVenueIds.includes(String(venue.id));
                            const rating = (venue as any).rating || '4.9';
                            const reviewCount =
                              (venue as any).reviews || (venue as any).reviewCount || 128;
                            const facilitiesSnippet =
                              Array.isArray(venue.facilities) && venue.facilities.length > 0
                                ? venue.facilities.slice(0, 2).map(tData).join(' · ')
                                : t('A/C · Instant Booking');

                            return (
                              <div
                                key={venue.id}
                                onClick={() => handlePinpointVenueOnMap(venue, coords)}
                                className={`group relative flex cursor-pointer items-center gap-3.5 rounded-2xl border p-3 transition ${
                                  isFocused
                                    ? 'border-[#0B0B0C] dark:border-[#FF5A36] bg-white dark:bg-[#141416] shadow-md'
                                    : 'border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] hover:border-black/30 dark:hover:border-white/30'
                                }`}
                              >
                                {isFocused && (
                                  <span className="absolute bottom-3 left-0 top-3 w-1 rounded-r-full bg-[#FF5A36]" />
                                )}

                                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-black/5 dark:bg-white/5">
                                  <img
                                    src={resolveVenueImage(venue.image || venue.image_url)}
                                    alt={venue.name}
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      e.currentTarget.onerror = null;
                                      if (!e.currentTarget.src.endsWith(DEFAULT_VENUE_IMAGE)) {
                                        e.currentTarget.src = DEFAULT_VENUE_IMAGE;
                                      }
                                    }}
                                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                                  />
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <h4 className="truncate text-sm font-black text-[#0B0B0C] dark:text-white">
                                      {venue.name}
                                    </h4>
                                    <button
                                      type="button"
                                      aria-label={
                                        isFav
                                          ? t('Remove from favourites')
                                          : t('Save to favourites')
                                      }
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleToggleFavorite(String(venue.id));
                                      }}
                                      className="shrink-0 p-0.5 text-black/45 dark:text-white/45 hover:text-[#FF5A36]"
                                    >
                                      <Star
                                        size={15}
                                        className={
                                          isFav
                                            ? 'fill-[#FF5A36] text-[#FF5A36]'
                                            : 'text-current'
                                        }
                                      />
                                    </button>
                                  </div>

                                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-black/65 dark:text-white/65">
                                    <span className="text-[#FF5A36]">★</span>
                                    <span className="font-extrabold text-[#0B0B0C] dark:text-white">
                                      {rating}
                                    </span>
                                    <span className="text-black/45 dark:text-white/45">
                                      {t('({n} reviews)', { n: reviewCount })} · {tData(venue.area || 'Bangkok')}
                                    </span>
                                  </p>

                                  <p className="mt-0.5 truncate text-[11px] text-black/50 dark:text-white/55">
                                    {tData(venue.sport)} · {facilitiesSnippet}
                                  </p>

                                  <div className="mt-2.5 flex items-center justify-between gap-2">
                                    <p className="text-sm font-black text-[#0B0B0C] dark:text-white">
                                      {money(venue.price)}
                                      <span className="text-[11px] font-medium text-black/45 dark:text-white/45">
                                        {' '}
                                        {t('/ hr')}
                                      </span>
                                    </p>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenVenueModal(venue);
                                      }}
                                      className={`rounded-lg px-3.5 py-1.5 text-[11px] font-extrabold transition ${
                                        isFocused
                                          ? 'bg-[#FF5A36] text-white shadow-xs shadow-[#FF5A36]/30 hover:bg-[#E54724]'
                                          : 'border border-black/15 dark:border-white/20 bg-white dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-white hover:border-[#0B0B0C] dark:hover:border-[#FF5A36]'
                                      }`}
                                    >
                                      {t('Book court')}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* RIGHT COLUMN: INTERACTIVE MAP STARTING AT DEVICE LOCATION */}
                  <div className="relative isolate z-0 h-[540px] lg:h-[660px] w-full overflow-hidden rounded-2xl border border-black/12 dark:border-white/15 bg-[#F4F4F5] dark:bg-[#141416] shadow-xs">
                    <div ref={mapContainerRef} className="h-full w-full z-0" />

                    {/* Top-Center "Search this area" Pill */}
                    <div className="pointer-events-none absolute inset-x-0 top-4 z-[500] flex justify-center px-4">
                      <button
                        type="button"
                        onClick={handleSearchThisArea}
                        className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-black/12 bg-white px-4 py-2 text-xs font-extrabold text-[#0B0B0C] shadow-md transition hover:border-[#FF5A36] hover:text-[#FF5A36]"
                      >
                        <Search size={13} className="text-[#FF5A36]" />
                        {mapMoved || !mapBoundsFilter
                          ? t('Search this area')
                          : t('Area updated')}
                      </button>
                    </div>

                    {/* Top-Right Controls: Expand + Zoom + Device GPS */}
                    <div className="absolute right-3.5 top-4 z-[500] flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => setMapExpanded((prev) => !prev)}
                        title={mapExpanded ? t('Show venue list') : t('Expand map')}
                        aria-label={mapExpanded ? t('Show venue list') : t('Expand map')}
                        className="grid h-9 w-9 place-items-center rounded-xl border border-black/12 bg-white text-[#0B0B0C] shadow-md transition hover:bg-black/5"
                      >
                        {mapExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                      </button>

                      <div className="flex flex-col overflow-hidden rounded-xl border border-black/12 bg-white shadow-md">
                        <button
                          type="button"
                          onClick={() => mapInstanceRef.current?.zoomIn()}
                          aria-label={t('Zoom in')}
                          className="grid h-9 w-9 place-items-center border-b border-black/10 text-[#0B0B0C] hover:bg-black/5"
                        >
                          <Plus size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => mapInstanceRef.current?.zoomOut()}
                          aria-label={t('Zoom out')}
                          className="grid h-9 w-9 place-items-center border-b border-black/10 text-[#0B0B0C] hover:bg-black/5"
                        >
                          <Minus size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={handleRecenterDevice}
                          title={t('Center on my current device location')}
                          aria-label={t('Center on my current device location')}
                          className="grid h-9 w-9 place-items-center text-[#FF5A36] hover:bg-black/5"
                        >
                          <Crosshair size={15} />
                        </button>
                      </div>
                    </div>

                    {/* Bottom-Right Floating Active Venue Preview Card */}
                    {focusedItem && (
                      <button
                        type="button"
                        onClick={() => handleOpenVenueModal(focusedItem.venue)}
                        className="group absolute bottom-4 right-4 z-[500] flex max-w-[290px] items-start justify-between gap-3 rounded-2xl border border-black/12 bg-white p-3.5 text-left shadow-xl transition hover:border-[#FF5A36]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black text-[#0B0B0C]">
                            {focusedItem.venue.name}
                          </p>
                          <p className="mt-0.5 text-[11px] font-medium text-black/55">
                            <span className="text-[#FF5A36]">★</span>{' '}
                            {(focusedItem.venue as any).rating || '4.9'} ·{' '}
                            {tData(focusedItem.venue.area || 'Bangkok')}
                          </p>
                          <p className="mt-1 text-[11px] font-extrabold text-[#FF5A36]">
                            {t('{price}/hr', { price: money(focusedItem.venue.price) })} ·{' '}
                            {t('Available today')}
                          </p>
                        </div>
                        <ArrowUpRight
                          size={15}
                          className="mt-0.5 shrink-0 text-black/50 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#FF5A36]"
                        />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 3. HOW MOTION WORKS (LIGHT SECTION MATCHING FIGMA) */}
          <section className="border-t border-black/10 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#111113] py-16 sm:py-20 transition-colors">
            <div className="mx-auto max-w-7xl px-5 lg:px-8">
              <div className="max-w-xl">
                <p className="text-[11px] font-black uppercase tracking-[.2em] text-[#FF5A36]">
                  {t('HOW MOTION WORKS')}
                </p>
                <h2 className="mt-2 text-3xl font-black tracking-[-.04em] text-[#0B0B0C] dark:text-white sm:text-4xl">
                  {t('From idea to first serve in 30 seconds.')}
                </h2>
              </div>

              <div className="mt-10 grid gap-5 md:grid-cols-3">
                {[
                  {
                    step: '01',
                    title: t('Search & Compare'),
                    desc: t('Filter Bangkok venues by sport, area, hourly rate, air conditioning, and live court availability.'),
                  },
                  {
                    step: '02',
                    title: t('Pick Your Slot'),
                    desc: t('Choose your date, multi-hour time window, and number of courts with real-time slot locking.'),
                  },
                  {
                    step: '03',
                    title: t('Play & Earn'),
                    desc: t('Confirm in seconds with PromptPay, invite teammates on Motion Feed, and earn reward points.'),
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#161618] p-6 shadow-xs"
                  >
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF2EF] dark:bg-[#FF5A36]/15 text-xs font-black text-[#FF5A36]">
                      {item.step}
                    </span>
                    <h3 className="mt-4 text-lg font-black tracking-tight text-[#0B0B0C] dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-xs leading-5 text-black/60 dark:text-white/60">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>

              {/* Venue Growth Banner */}
              <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-black/10 dark:border-white/10 bg-[#0B0B0C] px-6 py-6 text-white sm:flex-row sm:items-center sm:px-8">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[.2em] text-[#FF5A36]">
                    {t('OWN A COURT IN BANGKOK?')}
                  </p>
                  <h3 className="mt-1 text-xl font-black tracking-tight text-white">
                    {t('Fill off-peak hours and automate every booking.')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleForVenuesOpen}
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#FF5A36] px-5 py-3 text-xs font-extrabold text-white shadow-md shadow-[#FF5A36]/25 transition hover:bg-[#E54724]"
                >
                  {t('Grow your venue')} <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </section>

          {/* 4. WHY MOTION (DARK 6-CARD GRID MATCHING FIGMA) */}
          <section className="bg-[#0B0B0C] py-16 sm:py-20 text-white border-t border-white/10">
            <div className="mx-auto max-w-7xl px-5 lg:px-8">
              <div className="max-w-xl">
                <p className="text-[11px] font-black uppercase tracking-[.2em] text-[#FF5A36]">
                  {t('WHY MOTION')}
                </p>
                <h2 className="mt-2 text-3xl font-black tracking-[-.04em] text-white sm:text-4xl">
                  {t('Built for the way Bangkok plays.')}
                </h2>
              </div>

              <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  {
                    icon: Clock,
                    title: t('Live Availability'),
                    desc: t('See exact open courts by the hour. No more waiting for LINE replies or double bookings.'),
                  },
                  {
                    icon: ShieldCheck,
                    title: t('Instant PromptPay'),
                    desc: t('Fast, transparent THB pricing with instant confirmation and clear cancellation records.'),
                  },
                  {
                    icon: MapPin,
                    title: t('Verified Venues'),
                    desc: t('Curated indoor A/C and outdoor courts across Sukhumvit, Ari, Bang Na, Rama 9, and Salaya.'),
                  },
                  {
                    icon: Users,
                    title: t('Find Players Fast'),
                    desc: t('Short a partner for doubles? Post your booked court to Motion Feed and fill spots in minutes.'),
                  },
                  {
                    icon: Award,
                    title: t('Certified Coaches'),
                    desc: t('Browse verified Bangkok coaches by sport, level, and location to level up your rally.'),
                  },
                  {
                    icon: Trophy,
                    title: t('Motion Points'),
                    desc: t('Earn points automatically on every confirmed court booking and track your game history.'),
                  },
                ].map(({ icon: Icon, title, desc }) => (
                  <div
                    key={title}
                    className="rounded-2xl border border-white/10 bg-[#141416] p-6 transition hover:border-[#FF5A36]/50"
                  >
                    <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#FF5A36]/15 text-[#FF5A36]">
                      <Icon size={18} />
                    </div>
                    <h3 className="mt-4 text-base font-black text-white">{title}</h3>
                    <p className="mt-2 text-xs leading-5 text-white/60">{desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 5. FOR VENUES & COACHES (MATCHING LATEST FIGMA SCREENSHOT) */}
          <section className="bg-[#0B0B0C] py-16 sm:py-20 text-white border-t border-white/10">
            <div className="mx-auto max-w-7xl px-5 lg:px-8">
              <div className="max-w-2xl">
                <p className="text-[11px] font-black uppercase tracking-[.2em] text-[#FF5A36]">
                  {t('FOR VENUES & COACHES')}
                </p>
                <h2 className="mt-2 text-3xl font-black tracking-[-.04em] text-white sm:text-4xl">
                  {t('Built for the people who run the game.')}
                </h2>
                <p className="mt-3 text-sm leading-6 text-white/65">
                  {t('Zero upfront fees. Manage courts, fill off-peak slots, and connect with Bangkok\'s most active players — all from one clean dashboard.')}
                </p>
              </div>

              <div className="mt-10 grid gap-6 lg:grid-cols-2">
                {/* Partner Venues Card */}
                <div className="flex flex-col justify-between rounded-3xl border border-white/12 bg-[#141416] p-7 sm:p-8">
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#FF5A36] text-white">
                        <Building2 size={18} />
                      </span>
                      <span className="text-[11px] font-black uppercase tracking-[.18em] text-[#FF5A36]">
                        {t('PARTNER VENUES')}
                      </span>
                    </div>

                    <h3 className="mt-5 text-2xl font-black tracking-tight text-white">
                      {t('List your courts on Motion')}
                    </h3>
                    <p className="mt-2 text-xs leading-5 text-white/65">
                      {t('Stop losing bookings to missed LINE messages. Fill empty afternoon hours, accept instant PromptPay, and get paid out automatically.')}
                    </p>

                    <ul className="mt-5 space-y-2.5 text-xs font-semibold text-white/80">
                      {[
                        'Real-time court calendar & slot locking',
                        'Automated PromptPay payouts',
                        'Zero setup or monthly subscription fees',
                        'Live booking dashboard & revenue analytics',
                      ].map((item) => (
                        <li key={item} className="flex items-center gap-2.5">
                          <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[#FF5A36]/20 text-[#FF5A36]">
                            <Check size={11} strokeWidth={3} />
                          </span>
                          {tData(item)}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={handleForVenuesOpen}
                    className="mt-7 inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#FF5A36] px-6 py-3.5 text-xs font-extrabold text-white shadow-lg shadow-[#FF5A36]/25 transition hover:bg-[#E54724]"
                  >
                    {t('Register your venue')} <ArrowRight size={14} />
                  </button>
                </div>

                {/* Coaching Partners Card */}
                <div className="flex flex-col justify-between rounded-3xl border border-white/12 bg-[#141416] p-7 sm:p-8">
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-white">
                        <UserCheck size={18} />
                      </span>
                      <span className="text-[11px] font-black uppercase tracking-[.18em] text-white/70">
                        {t('COACHING PARTNERS')}
                      </span>
                    </div>

                    <h3 className="mt-5 text-2xl font-black tracking-tight text-white">
                      {t('Grow your coaching business')}
                    </h3>
                    <p className="mt-2 text-xs leading-5 text-white/65">
                      {t('Get discovered by players actively booking courts across Bangkok. Publish your profile, set your rates, and manage private or group sessions.')}
                    </p>

                    <ul className="mt-5 space-y-2.5 text-xs font-semibold text-white/80">
                      {[
                        'Verified coach profile & sport badges',
                        'Flexible session pricing & availability',
                        'Direct court + coach bundle bookings',
                        'Keep 100% of your coaching rate',
                      ].map((item) => (
                        <li key={item} className="flex items-center gap-2.5">
                          <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-white/15 text-white">
                            <Check size={11} strokeWidth={3} />
                          </span>
                          {tData(item)}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={handleForCoachesOpen}
                    className="mt-7 inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-white/25 bg-transparent px-6 py-3.5 text-xs font-extrabold text-white transition hover:border-white hover:bg-white/10"
                  >
                    {t('Join as a coach')} <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 6. READY TO PLAY? FINAL CTA BANNER */}
          <section className="relative overflow-hidden bg-[#0B0B0C] py-20 text-center text-white border-t border-white/10">
            <div
              className="pointer-events-none absolute inset-0 opacity-35"
              style={{
                background:
                  'radial-gradient(circle at 50% 50%, rgba(255,90,54,0.32) 0%, rgba(11,11,12,0) 65%)',
              }}
            />
            <div className="relative z-10 mx-auto max-w-3xl px-5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF5A36]/40 bg-[#FF5A36]/15 px-3.5 py-1 text-[10px] font-black uppercase tracking-[.2em] text-[#FF5A36]">
                {t('READY TO PLAY?')}
              </span>
              <h2 className="mt-5 text-[clamp(2.4rem,6vw,4.4rem)] font-black uppercase leading-[.95] tracking-[-.04em] text-white">
                {t('YOUR COURT IS WAITING.')}
              </h2>
              <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-white/65">
                {t('Pick your sport, choose a Bangkok venue, and lock in your slot in under 30 seconds.')}
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => handleNavigate('explore')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FF5A36] px-6 py-3.5 text-xs font-extrabold text-white shadow-lg shadow-[#FF5A36]/30 transition hover:bg-[#E54724]"
                >
                  {t('Book a court')} <ArrowRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={handleFindPlayersOpen}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/5 px-6 py-3.5 text-xs font-extrabold text-white transition hover:border-white hover:bg-white/10"
                >
                  {t('Find players')}
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {/* STRUCTURED MULTI-COLUMN FOOTER MATCHING FIGMA */}
      <footer className="border-t border-white/10 bg-[#0B0B0C] text-white transition-colors">
        <div className="mx-auto max-w-7xl px-5 pb-32 pt-12 lg:px-8 lg:pb-12">
          <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
            <div>
              <button
                type="button"
                className="btn-text-bounce flex items-center gap-2.5"
                onClick={() => handleNavigate()}
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[#FF5A36] text-white">
                  <Zap size={16} fill="currentColor" />
                </span>
                <span lang="en" className="text-xl font-black tracking-[-.06em] text-white">
                  motion<span className="text-[#FF5A36]">.</span>
                </span>
              </button>
              <p className="mt-3 max-w-xs text-xs leading-5 text-white/55">
                {t('Bangkok\'s home for booking courts, finding verified coaches, and locking in your next rally.')}
              </p>
            </div>

            <div>
              <p className="text-[10px] font-black uppercase tracking-[.18em] text-white/45">
                {t('PLAY')}
              </p>
              <ul className="mt-3 space-y-2 text-xs font-semibold text-white/75">
                <li>
                  <button
                    type="button"
                    onClick={() => handleNavigate('explore')}
                    className="hover:text-[#FF5A36] transition"
                  >
                    {t('Explore courts')}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={handleFindPlayersOpen}
                    className="hover:text-[#FF5A36] transition"
                  >
                    {t('Find players')}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={handleCoachesOpen}
                    className="hover:text-[#FF5A36] transition"
                  >
                    {t('Coaches')}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={handleBookingsOpen}
                    className="hover:text-[#FF5A36] transition"
                  >
                    {t('My bookings')}
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-[10px] font-black uppercase tracking-[.18em] text-white/45">
                {t('PARTNERS')}
              </p>
              <ul className="mt-3 space-y-2 text-xs font-semibold text-white/75">
                <li>
                  <button
                    type="button"
                    onClick={handleForVenuesOpen}
                    className="hover:text-[#FF5A36] transition"
                  >
                    {t('List your venue')}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={handleForCoachesOpen}
                    className="hover:text-[#FF5A36] transition"
                  >
                    {t('Become a coach')}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={handleVenueAdminAccess}
                    className="hover:text-[#FF5A36] transition"
                  >
                    {t('Venue dashboard')}
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-[10px] font-black uppercase tracking-[.18em] text-white/45">
                {t('SPORTS')}
              </p>
              <ul className="mt-3 space-y-2 text-xs font-semibold text-white/75">
                {SPORTS_LIST.filter((s) => s.name !== 'All sports')
                  .slice(0, 5)
                  .map((s) => (
                    <li key={s.name}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSport(s.name);
                          handleNavigate('explore');
                        }}
                        className="hover:text-[#FF5A36] transition"
                      >
                        {tData(s.name)}
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-white/45 sm:flex-row">
            <p>{t('© 2026 Motion. Built for the love of the game.')}</p>
            <p>{t('Bangkok, Thailand')}</p>
          </div>
        </div>
      </footer>

      {selected && (
        <VenueModal
          venue={selected}
          date={selectedDate}
          preferredSlots={windowSlots?.slots}
          setDate={setSelectedDate}
          user={user}
          initialCoords={resolvedCoordsMap[String(selected.id)] ?? null}
          onClose={handleCloseVenueModal}
          onBookSuccess={(newBooking) => {
            // Signed in, load what was saved: each hour is its own booking there
            if (user?.email) void reloadBookings();
            else setBookings((old) => [newBooking, ...old]);
            setConfirmed(newBooking);
            navigateTo(activeView, null);
          }}
        />
      )}

      {showAuthModal && (
        <AuthModal
          initialMode={isChoosingPassword ? 'new-password' : 'sign-in'}
          initialError={authLink.error ?? ''}
          onClose={closeAuthModal}
          onSuccess={closeAuthModal}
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
              {t('You\'re in. Game on!')}
            </h2>

            <div className="mt-4 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0B0B0C] p-4 text-sm space-y-2">
              <div className="flex justify-between items-start">
                <div>
                  <p className="font-extrabold text-[#0B0B0C] dark:text-white">
                    {tBooking(confirmed.venue)}
                  </p>
                  <p className="text-xs text-black/50 dark:text-white/60 mt-0.5">
                    {tDate(confirmed.date)} · {tBooking(confirmed.time)}
                  </p>
                </div>
                <p className="font-black text-[#0B0B0C] dark:text-white">
                  {money(confirmed.price)}
                </p>
              </div>

              {(user || (confirmed.pointsEarned && confirmed.pointsEarned > 0)) && (
                <div className="flex items-center justify-between border-t border-black/10 dark:border-white/10 pt-2 text-xs font-bold text-[#FF5A36]">
                  <span>⚡ {t('Points Earned:')}</span>
                  <span className="rounded-full bg-[#FF5A36] px-2.5 py-0.5 font-black text-white">
                    {t('+{n} PTS', {
                      n: confirmed.pointsEarned || Math.floor(confirmed.price / 10),
                    })}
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
                <Users size={16} /> {t('Post to Find Players to fill spots')}
              </button>

              <button
                onClick={() => {
                  setConfirmed(null);
                  handleBookingsOpen();
                }}
                className="w-full rounded-full border border-black/15 dark:border-white/20 bg-[#0B0B0C] dark:bg-white py-3 text-sm font-extrabold text-white dark:text-[#0B0B0C] transition hover:opacity-90"
              >
                {t('View my bookings')}
              </button>

              <button
                onClick={closeConfirmedModal}
                className="w-full rounded-full border border-black/15 dark:border-white/15 bg-transparent py-2.5 text-xs font-bold text-black/65 dark:text-white/70 transition hover:bg-black/5 dark:hover:bg-white/10 hover:text-black dark:hover:text-white"
              >
                {t('Done')}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}