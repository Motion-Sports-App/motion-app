'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { MapPin, Star, X } from 'lucide-react';
import { bookingService, type Booking } from '@/lib/services/bookingService';
import { ALL_BOOKING_SLOTS, DEFAULT_VENUE_IMAGE, money } from '@/lib/constants';
import type { Venue } from '@/lib/data';
import { supabase } from '@/lib/supabase';

const today = new Date();
const dateLabel = (d: Date) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

type LatLng = { lat: number; lng: number };

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/**
 * Extracts exact coordinates from any Google Maps URL format:
 * - .../@13.7945,100.3215,17z
 * - ...!3d13.7945!4d100.3215
 * - ...?q=13.7945,100.3215 or ?query=13.7945,100.3215 or ?ll=13.7945,100.3215
 */
function extractCoordsFromGoogleMapsUrl(url?: string | null): LatLng | null {
  if (!url) return null;

  // 1. Prefer exact place pin (!3dLAT!4dLNG) over viewport center (@LAT,LNG)
  const bangMatch = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (bangMatch) {
    const lat = parseFloat(bangMatch[1]);
    const lng = parseFloat(bangMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // 2. Viewport / path @LAT,LNG
  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // 3. Query params (?q=lat,lng, ?query=lat,lng, ?ll=lat,lng, ?center=lat,lng)
  const paramMatch = url.match(
    /[?&](?:q|query|ll|center)=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i
  );
  if (paramMatch) {
    const lat = parseFloat(paramMatch[1]);
    const lng = parseFloat(paramMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  return null;
}

function InteractiveVenueLeafletMap({
  coords,
  venueName,
  address,
}: {
  coords: LatLng | null;
  venueName: string;
  address?: string;
}) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);

  useEffect(() => {
    if (!coords || !mapContainerRef.current) return;
    let cancelled = false;

    const initLeaflet = async () => {
      // Load Leaflet CSS once
      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }

      // Load Leaflet JS once
      if (!(window as any).L) {
        await new Promise<void>((resolve, reject) => {
          const existing = document.getElementById('leaflet-js');
          if (existing) {
            existing.addEventListener('load', () => resolve());
            return;
          }
          const script = document.createElement('script');
          script.id = 'leaflet-js';
          script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Leaflet'));
          document.body.appendChild(script);
        });
      }

      if (cancelled || !mapContainerRef.current) return;
      const L = (window as any).L;

      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      const map = L.map(mapContainerRef.current, {
        center: [coords.lat, coords.lng],
        zoom: 16,
        scrollWheelZoom: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      const pinIcon = L.divIcon({
        className: 'motion-leaflet-pin',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:#101310;border:3px solid #d8ff3e;box-shadow:0 4px 12px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">
          <div style="width:8px;height:8px;border-radius:9999px;background:#d8ff3e;"></div>
        </div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([coords.lat, coords.lng], { icon: pinIcon }).addTo(
        map
      );
      marker.bindPopup(
        `<div style="font-family:sans-serif;font-size:12px;">
          <strong>${venueName}</strong>
          ${address ? `<div style="margin-top:2px;color:#555;">${address}</div>` : ''}
        </div>`
      );

      mapInstanceRef.current = map;
      setTimeout(() => map.invalidateSize(), 120);
    };

    initLeaflet().catch((err) => console.error('Leaflet error:', err));

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [coords?.lat, coords?.lng, venueName, address]);

  if (!coords) {
    return (
      <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-black/45 dark:text-[#F7F8F4]/50">
        Loading map pin...
      </div>
    );
  }

  return <div ref={mapContainerRef} className="h-full w-full z-0" />;
}

export default function VenueModal({
  venue,
  date,
  setDate,
  user,
  onClose,
  onBookSuccess,
}: {
  venue: Venue;
  date: string;
  setDate: (v: string) => void;
  user?: any;
  onClose: () => void;
  onBookSuccess: (booking: Booking) => void;
}) {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [slotBookings, setSlotBookings] = useState<Record<string, number>>({});
  const [loadingAvailability, setLoadingAvailability] = useState(true);
  const [liveVenueData, setLiveVenueData] = useState<any>(venue);
  const [resolvedCoords, setResolvedCoords] = useState<LatLng | null>(null);

  useEffect(() => {
    setLiveVenueData(venue);
  }, [venue]);

  useEffect(() => {
    let active = true;
    async function fetchLatestVenueConfig() {
      if (!venue.id) return;
      const { data, error } = await supabase
        .from('venues')
        .select('*')
        .eq('id', venue.id)
        .single();

      if (!error && data && active) {
        setLiveVenueData((prev: any) => ({ ...prev, ...data }));
      }
    }
    fetchLatestVenueConfig();
    return () => {
      active = false;
    };
  }, [venue.id]);

  // Resolve exact coordinates for Leaflet from DB columns -> Google Maps URL -> Geocoding
  useEffect(() => {
    let active = true;

    async function resolveVenueLocation() {
      const v = liveVenueData || venue;

      // 1. Check explicit lat/lng columns in DB
      const dbLat = Number(v.latitude ?? v.lat);
      const dbLng = Number(v.longitude ?? v.lng);
      if (isValidLatLng(dbLat, dbLng)) {
        if (active) setResolvedCoords({ lat: dbLat, lng: dbLng });
        return;
      }

      // 2. Parse coordinates directly from google_maps_url
      const mapsUrl: string = v.google_maps_url || '';
      const parsedFromUrl = extractCoordsFromGoogleMapsUrl(mapsUrl);
      if (parsedFromUrl) {
        if (active) setResolvedCoords(parsedFromUrl);
        return;
      }

      // 3. If it's a shortened Google Maps link (maps.app.goo.gl / goo.gl), expand via API if available
      if (mapsUrl && /maps\.app\.goo\.gl|goo\.gl\/maps/i.test(mapsUrl)) {
        try {
          const res = await fetch(
            `/api/resolve-map?url=${encodeURIComponent(mapsUrl)}`
          );
          if (res.ok) {
            const data = await res.json();
            if (isValidLatLng(Number(data.lat), Number(data.lng))) {
              if (active) {
                setResolvedCoords({
                  lat: Number(data.lat),
                  lng: Number(data.lng),
                });
              }
              return;
            }
          }
        } catch {
          // fall through to smart geocoding
        }
      }

      // 4. Smart Nominatim geocoding fallback (try venue name + area first, then cleaned address)
      const candidates = [
        `${v.name}, ${v.area || 'Bangkok'}, Thailand`,
        v.address
          ? `${v.name}, ${v.address.replace(/หมู่\s*\d+/g, '').trim()}`
          : null,
        v.address || null,
      ].filter(Boolean) as string[];

      for (const candidate of candidates) {
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=th&q=${encodeURIComponent(
              candidate
            )}`
          );
          const results = await res.json();
          if (Array.isArray(results) && results.length > 0) {
            const lat = parseFloat(results[0].lat);
            const lng = parseFloat(results[0].lon);
            if (isValidLatLng(lat, lng)) {
              if (active) setResolvedCoords({ lat, lng });
              return;
            }
          }
        } catch {
          // try next candidate
        }
      }
    }

    resolveVenueLocation();
    return () => {
      active = false;
    };
  }, [liveVenueData, venue]);

  const [selectedSlots, setSelectedSlots] = useState<string[]>(['14:00 - 15:00']);
  const [courtCount, setCourtCount] = useState<number>(1);

  const totalCourts = liveVenueData?.total_courts || venue.total_courts || 4;

  const availableSlots = useMemo(() => {
    const rawHours =
      liveVenueData?.operating_hours ?? (venue as any).operating_hours;

    let openStr = (venue as any).open_time || '08:00';
    let closeStr = (venue as any).close_time || '22:00';

    if (typeof rawHours === 'string') {
      const trimmed = rawHours.trim();
      if (trimmed.startsWith('{')) {
        try {
          const parsed = JSON.parse(trimmed);
          openStr =
            parsed.open_time || parsed.open || parsed.start || parsed.openTime || openStr;
          closeStr =
            parsed.close_time || parsed.close || parsed.end || parsed.closeTime || closeStr;
        } catch {
          // ignore malformed JSON
        }
      } else {
        const times = trimmed.match(/\d{1,2}:\d{2}/g);
        if (times && times.length >= 2) {
          openStr = times[0];
          closeStr = times[1];
        }
      }
    } else if (rawHours && typeof rawHours === 'object') {
      openStr =
        rawHours.open_time || rawHours.open || rawHours.start || rawHours.openTime || openStr;
      closeStr =
        rawHours.close_time || rawHours.close || rawHours.end || rawHours.closeTime || closeStr;
    }

    const openHour = parseInt(String(openStr).split(':')[0], 10);
    const closeHour = parseInt(String(closeStr).split(':')[0], 10);

    const safeOpen = isNaN(openHour) ? 8 : openHour;
    const safeClose = isNaN(closeHour) ? 22 : closeHour === 0 ? 24 : closeHour;

    return ALL_BOOKING_SLOTS.filter((slot) => {
      const slotStartHour = parseInt(slot.split(':')[0], 10);
      return slotStartHour >= safeOpen && slotStartHour < safeClose;
    });
  }, [liveVenueData?.operating_hours, venue]);

  const mapSearchQuery = encodeURIComponent(
    `${venue.name} ${venue.address || venue.area || 'Bangkok'}`
  );
  const googleMapsUrl =
    liveVenueData?.google_maps_url ||
    venue.google_maps_url ||
    `https://www.google.com/maps/search/?api=1&query=${mapSearchQuery}`;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (user) {
      setCustomerEmail(user.email || '');
      setCustomerName(user.user_metadata?.full_name || '');
    }
  }, [user]);

  useEffect(() => {
    async function fetchAvailability() {
      if (!venue.id || !date) return;
      setLoadingAvailability(true);
      const counts = await bookingService.getOccupiedSlots(venue.id, date);
      setSlotBookings(counts);
      setLoadingAvailability(false);
    }
    fetchAvailability();
  }, [venue.id, date]);

  const maxAvailableCourts = useMemo(() => {
    if (selectedSlots.length === 0) return totalCourts;
    const remainingPerSelected = selectedSlots.map((s) => {
      const booked = slotBookings[s] || 0;
      return Math.max(0, totalCourts - booked);
    });
    const calculatedMin = Math.min(...remainingPerSelected);
    return isFinite(calculatedMin) ? calculatedMin : totalCourts;
  }, [selectedSlots, slotBookings, totalCourts]);

  useEffect(() => {
    if (selectedSlots.length === 0) return;
    const firstSelectedBooked = slotBookings[selectedSlots[0]] || 0;
    if (firstSelectedBooked >= totalCourts) {
      const firstOpen = ALL_BOOKING_SLOTS.find((s) => (slotBookings[s] || 0) < totalCourts);
      if (firstOpen) {
        setSelectedSlots([firstOpen]);
      }
    }
  }, [slotBookings, totalCourts]);

  useEffect(() => {
    if (courtCount > maxAvailableCourts && maxAvailableCourts > 0) {
      setCourtCount(maxAvailableCourts);
    } else if (maxAvailableCourts > 0 && courtCount < 1) {
      setCourtCount(1);
    }
  }, [maxAvailableCourts, courtCount]);

  const toggleSlot = (slot: string) => {
    const currentBooked = slotBookings[slot] || 0;
    if (currentBooked >= totalCourts) return;

    if (selectedSlots.includes(slot)) {
      if (selectedSlots.length > 1) {
        setSelectedSlots(selectedSlots.filter((s) => s !== slot));
      }
    } else {
      setSelectedSlots([...selectedSlots, slot].sort());
    }
  };

  const totalHours = selectedSlots.length;
  const totalPrice = venue.price * totalHours * courtCount;

  const isFormValid =
    date &&
    date >= dateLabel(today) &&
    selectedSlots.length > 0 &&
    maxAvailableCourts > 0 &&
    courtCount <= maxAvailableCourts &&
    (user || (customerName.trim().length > 0 && customerEmail.trim().length > 0));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isFormValid || submitting) return;

    setSubmitting(true);
    setErrorMsg('');

    const sortedSlots = [...selectedSlots].sort();
    const startRange = sortedSlots[0].split(' - ')[0];
    const endRange = sortedSlots[sortedSlots.length - 1].split(' - ')[1];

    const formattedTimeString =
      sortedSlots.length === 1
        ? sortedSlots[0]
        : `${startRange} – ${endRange} (${sortedSlots.length} hrs)`;

    const timeSummary = selectedSlots.join(', ');

    const finalCustomerName = user
      ? user.user_metadata?.full_name || user.email?.split('@')[0] || 'Logged In User'
      : customerName;

    const finalCustomerEmail = user ? user.email || '' : customerEmail;

    const result = await bookingService.createViaRPC({
      venueId: venue.id,
      venueName: venue.name,
      sport: venue.sport,
      date,
      timeSlot: timeSummary,
      courtCount,
      totalPrice,
      customerName: finalCustomerName,
      customerEmail: finalCustomerEmail,
      totalCourts,
    });

    if (!result.success) {
      console.error('RPC Error:', result.error);
      setErrorMsg(result.error || 'Failed to save booking. Please try again.');
      setSubmitting(false);
      return;
    }

    const bookingCode = result.data.booking_code;
    const pointsEarned = result.data.points_earned;

    const newBooking: Booking = {
      id: bookingCode,
      venue: `${venue.name} (${courtCount} Court${courtCount > 1 ? 's' : ''})`,
      sport: venue.sport,
      date,
      time: formattedTimeString,
      price: totalPrice,
      pointsEarned: pointsEarned,
      status: 'Confirmed',
    };

    setSubmitting(false);
    const refreshedCounts = await bookingService.getOccupiedSlots(venue.id, date);
    setSlotBookings(refreshedCounts);
    onBookSuccess(newBooking);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="fixed inset-0 bg-black/60 transition-opacity" onClick={onClose} />
      <div
        className="relative z-10 max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl border border-transparent dark:border-white/10 bg-white dark:bg-[#16171A] sm:rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-48 sm:h-56">
          <img src={venue.image || DEFAULT_VENUE_IMAGE} alt={venue.name} className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/90 dark:bg-[#16171A]/90 text-[#101310] dark:text-[#F7F8F4] hover:bg-white dark:hover:bg-[#16171A] shadow-md"
          >
            <X size={19} />
          </button>
          <span className="absolute bottom-4 left-4 rounded-full bg-[#d8ff3e] px-3 py-2 text-[10px] font-black tracking-widest text-[#101310]">
            {venue.sport.toUpperCase()}
          </span>
        </div>

        <div className="grid gap-7 p-5 sm:grid-cols-[1fr_1.1fr] sm:p-8">
          <div>
            <p className="flex items-center gap-1 text-xs font-bold text-black/50 dark:text-[#F7F8F4]/60">
              <MapPin size={14} />
              {venue.area}
            </p>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">{venue.name}</h2>
            <div className="mt-2 flex items-center gap-1 text-sm text-[#101310] dark:text-[#F7F8F4]">
              <Star size={15} fill="#d6a927" stroke="#d6a927" />
              <b>{venue.rating || 'New'}</b>
              <span className="text-black/45 dark:text-[#F7F8F4]/50">({venue.reviews || 0} reviews)</span>
            </div>

            <p className="mt-4 text-xs leading-5 text-black/60 dark:text-[#F7F8F4]/70">
              {venue.description || 'No description provided.'}
            </p>

            <div className="mt-3 block sm:hidden">
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] hover:bg-gray-200 dark:hover:bg-white/10 transition"
              >
                Open in Google Maps ↗
              </a>
            </div>

            <div className="mt-5 hidden sm:block">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4] uppercase">Address</h3>
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-extrabold text-[#758e1b] dark:text-[#d8ff3e] hover:underline"
                >
                  Open in Google Maps ↗
                </a>
              </div>
              {venue.address && <p className="mb-2 text-xs text-black/60 dark:text-[#F7F8F4]/70">{venue.address}</p>}
              <div className="h-44 w-full overflow-hidden rounded-xl border border-black/10 dark:border-white/10 bg-gray-100 dark:bg-[#0B0B0C]">
                <InteractiveVenueLeafletMap
                  coords={resolvedCoords}
                  venueName={venue.name}
                  address={venue.address}
                />
              </div>
            </div>

            <h3 className="mt-5 text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4] uppercase">Facilities</h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {venue.facilities.map((f) => (
                <span key={f} className="rounded-full bg-[#f2f4ed] dark:bg-[#0B0B0C] dark:border dark:border-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#101310] dark:text-[#F7F8F4]">
                  {f}
                </span>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="rounded-2xl bg-[#f7f8f4] dark:bg-[#0B0B0C] p-5 border border-black/10 dark:border-white/10">
            <div className="flex items-end justify-between border-b border-black/10 dark:border-white/10 pb-3">
              <h3 className="text-base font-black text-[#101310] dark:text-[#F7F8F4]">Select Slots</h3>
              <p className="text-[#101310] dark:text-[#F7F8F4]">
                <b className="text-lg">{money(venue.price)}</b>
                <span className="text-xs text-black/45 dark:text-[#F7F8F4]/50">/hr/court</span>
              </p>
            </div>

            <label className="mt-3 block text-xs font-bold text-black/55 dark:text-[#F7F8F4]/60 uppercase">
              Date
              <input
                type="date"
                value={date}
                min={dateLabel(today)}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
              />
            </label>

            <div className="mt-3">
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-xs font-bold text-black/55 dark:text-[#F7F8F4]/60 uppercase">Time Slot(s)</span>
                {loadingAvailability ? (
                  <span className="text-[10px] text-black/40 dark:text-[#F7F8F4]/50 font-semibold">Checking...</span>
                ) : (
                  <span className="text-[10px] font-extrabold text-[#758e1b] dark:text-[#d8ff3e] bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-2 py-0.5 rounded-full">
                    Multi-select active
                  </span>
                )}
              </div>

              <div className="max-h-40 overflow-y-auto grid grid-cols-2 gap-1.5 p-1 border border-black/10 dark:border-white/10 rounded-xl bg-white dark:bg-[#16171A]">
                {availableSlots.map((slot) => {
                  const isSelected = selectedSlots.includes(slot);
                  const booked = slotBookings[slot] || 0;
                  const isFull = booked >= totalCourts;
                  const remaining = Math.max(0, totalCourts - booked);

                  return (
                    <button
                      type="button"
                      key={slot}
                      disabled={isFull}
                      onClick={() => toggleSlot(slot)}
                      className={`relative rounded-lg py-2 px-2 text-xs font-bold transition text-center flex flex-col items-center justify-center ${
                        isFull
                          ? 'bg-gray-100 dark:bg-white/5 text-gray-400 dark:text-[#F7F8F4]/30 opacity-50 cursor-not-allowed line-through'
                          : isSelected
                          ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-sm'
                          : 'bg-[#f7f8f4] dark:bg-[#0B0B0C] text-[#101310] dark:text-[#F7F8F4] hover:bg-gray-200 dark:hover:bg-white/10'
                      }`}
                    >
                      <span>{slot} {isSelected && '✓'}</span>
                      <span className="text-[9px] font-normal opacity-80 mt-0.5">
                        {isFull ? 'Full' : `${remaining} courts available`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-3 border-t border-black/10 dark:border-white/10 pt-3">
              <div className="flex items-center justify-between">
                <div>
                  <label className="text-xs font-bold text-black/70 dark:text-[#F7F8F4]/80 uppercase block">Courts</label>
                  <span className="text-[10px] text-black/40 dark:text-[#F7F8F4]/50">Max {maxAvailableCourts} for selected time</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={courtCount <= 1}
                    onClick={() => setCourtCount((prev) => Math.max(1, prev - 1))}
                    className="h-7 w-7 rounded-lg border border-black/15 dark:border-white/10 bg-white dark:bg-[#16171A] font-extrabold text-xs text-[#101310] dark:text-[#F7F8F4] hover:bg-gray-100 dark:hover:bg-white/10 disabled:opacity-40"
                  >
                    -
                  </button>
                  <span className="w-5 text-center text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">{courtCount}</span>
                  <button
                    type="button"
                    disabled={courtCount >= maxAvailableCourts || maxAvailableCourts === 0}
                    onClick={() => setCourtCount((prev) => Math.min(maxAvailableCourts, prev + 1))}
                    className="h-7 w-7 rounded-lg border border-black/15 dark:border-white/10 bg-white dark:bg-[#16171A] font-extrabold text-xs text-[#101310] dark:text-[#F7F8F4] hover:bg-gray-100 dark:hover:bg-white/10 disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-3 border-t border-black/10 dark:border-white/10 pt-3">
              {user ? (
                <div className="flex items-center justify-between rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs">
                  <div className="min-w-0 pr-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-black/40 dark:text-[#F7F8F4]/50">Booking as</p>
                    <p className="truncate font-bold text-[#101310] dark:text-[#F7F8F4]">{user.user_metadata?.full_name || user.email}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#d8ff3e] px-2 py-0.5 text-[10px] font-black text-[#101310]">✓ Logged In</span>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/60">Guest Information</p>
                  <input
                    type="text"
                    required
                    placeholder="Name *"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-black/40 dark:focus:border-[#d8ff3e]"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Email *"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-black/40 dark:focus:border-[#d8ff3e]"
                  />
                </div>
              )}
            </div>

            {errorMsg && <p className="mt-2 text-xs font-bold text-red-600 dark:text-red-400">{errorMsg}</p>}

            <div className="mt-3 rounded-xl bg-[#eef7cf] dark:bg-[#d8ff3e]/15 dark:border dark:border-[#d8ff3e]/30 p-2.5 text-xs text-[#101310] dark:text-[#F7F8F4] space-y-0.5">
              <div className="flex justify-between font-medium text-[11px] text-black/70 dark:text-[#F7F8F4]/70">
                <span>{totalHours} hr(s) × {courtCount} court(s)</span>
                <span>{money(venue.price)}/hr</span>
              </div>
              <div className="flex justify-between items-center font-black text-sm pt-0.5 border-t border-black/10 dark:border-white/10">
                <span>Total Fee</span>
                <span className="text-base text-[#101310] dark:text-[#d8ff3e]">{money(totalPrice)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={!isFormValid || submitting}
              className="mt-3 w-full rounded-full bg-[#d8ff3e] py-3 text-xs font-black text-[#101310] transition hover:bg-[#c9f02e] disabled:opacity-50"
            >
              {submitting ? 'Processing...' : `Confirm Booking (${money(totalPrice)})`}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}