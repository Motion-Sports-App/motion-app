'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Calendar,
  Check,
  ExternalLink,
  MapPin,
  Minus,
  Plus,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { bookingService, type Booking } from '@/lib/services/bookingService';
import { ALL_BOOKING_SLOTS, DEFAULT_VENUE_IMAGE, money, resolveVenueImage } from '@/lib/constants';
import type { Venue } from '@/lib/data';
import { useLanguage } from '@/components/LanguageProvider';
import { supabase } from '@/lib/supabase';

const today = new Date();
const dateLabel = (d: Date) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function VenueModal({
  venue,
  date,
  setDate,
  user,
  initialCoords: _initialCoords,
  onClose,
  onBookSuccess,
}: {
  venue: Venue;
  date: string;
  setDate: (v: string) => void;
  user?: any;
  initialCoords?: any;
  onClose: () => void;
  onBookSuccess: (booking: Booking) => void;
}) {
  const { t, tData, tError } = useLanguage();
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isVisible, setIsVisible] = useState(false);

  const [slotBookings, setSlotBookings] = useState<Record<string, number>>({});
  const [loadingAvailability, setLoadingAvailability] = useState(true);
  const [liveVenueData, setLiveVenueData] = useState<any>(venue);

  const resolvedVenueImage =
    liveVenueData?.image ||
    liveVenueData?.image_url ||
    venue.image ||
    venue.image_url ||
    DEFAULT_VENUE_IMAGE;

  const [imgSrc, setImgSrc] = useState(resolvedVenueImage);

  useEffect(() => {
    setImgSrc(resolvedVenueImage);
  }, [resolvedVenueImage]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsVisible(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const handleAnimatedClose = useCallback(() => {
    setIsVisible(false);
    setTimeout(() => {
      onClose();
    }, 180);
  }, [onClose]);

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
            parsed.open_time ||
            parsed.open ||
            parsed.start ||
            parsed.openTime ||
            openStr;
          closeStr =
            parsed.close_time ||
            parsed.close ||
            parsed.end ||
            parsed.closeTime ||
            closeStr;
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
        rawHours.open_time ||
        rawHours.open ||
        rawHours.start ||
        rawHours.openTime ||
        openStr;
      closeStr =
        rawHours.close_time ||
        rawHours.close ||
        rawHours.end ||
        rawHours.closeTime ||
        closeStr;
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
      if (e.key === 'Escape') handleAnimatedClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleAnimatedClose]);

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
      const firstOpen = availableSlots.find(
        (s) => (slotBookings[s] || 0) < totalCourts
      );
      if (firstOpen) {
        setSelectedSlots([firstOpen]);
      }
    }
  }, [slotBookings, totalCourts, availableSlots, selectedSlots]);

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
    (user ||
      (customerName.trim().length > 0 && customerEmail.trim().length > 0));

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
      ? user.user_metadata?.full_name ||
        user.email?.split('@')[0] ||
        'Logged In User'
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
      pointsEarned,
      status: 'Confirmed',
    };

    setSubmitting(false);
    const refreshedCounts = await bookingService.getOccupiedSlots(
      venue.id,
      date
    );
    setSlotBookings(refreshedCounts);
    onBookSuccess(newBooking);
  }

  const facilities = Array.isArray(venue.facilities) ? venue.facilities : [];

  return (
    <div
      className={`fixed inset-0 z-[1200] flex items-end justify-center sm:items-center sm:p-4 lg:p-6 transition-all duration-200 ease-out ${
        isVisible
          ? 'bg-black/70 backdrop-blur-xs opacity-100'
          : 'bg-black/0 backdrop-blur-none opacity-0'
      }`}
      onClick={handleAnimatedClose}
    >
      <div
        className={`relative z-10 max-h-[92dvh] w-full max-w-5xl overflow-y-auto rounded-t-3xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] sm:rounded-3xl shadow-2xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isVisible
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-5 scale-95 opacity-0'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* TOP HERO BANNER */}
        <div className="relative h-44 sm:h-56 w-full overflow-hidden bg-[#141416]">
          <img
            src={imgSrc}
            alt={venue.name}
            referrerPolicy="no-referrer"
            onError={() => {
              if (imgSrc !== DEFAULT_VENUE_IMAGE) {
                setImgSrc(DEFAULT_VENUE_IMAGE);
              }
            }}
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

          <button
            type="button"
            onClick={handleAnimatedClose}
            aria-label={t('Close venue modal')}
            className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full border border-black/15 dark:border-white/20 bg-white dark:bg-[#1C1C20] text-[#0B0B0C] dark:text-white hover:border-[#FF5A36] hover:text-[#FF5A36] shadow-md transition"
          >
            <X size={19} />
          </button>

          <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="inline-block rounded-full bg-[#FF5A36] px-3 py-1 text-[10px] font-black tracking-widest text-white shadow-md">
                {tData(venue.sport).toUpperCase()}
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-xs">
                {venue.name}
              </h2>
            </div>

            <div className="flex items-center gap-2 rounded-full border border-white/15 bg-black/75 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-sm">
              <Star size={14} fill="#FF5A36" stroke="#FF5A36" />
              <span>{venue.rating || t('New')}</span>
              <span className="text-white/75">
                {t('({n} reviews)', { n: venue.reviews || 0 })} · {tData(venue.area)}
              </span>
            </div>
          </div>
        </div>

        {/* MAIN MODAL BODY */}
        <div className="p-4 sm:p-7 lg:p-8 space-y-6">
          {/* 1. ADDRESS FIRST (WITH EXTERNAL GOOGLE MAPS LINK) */}
          <div className="rounded-2xl border border-black/10 dark:border-white/12 bg-[#FAFAFA] dark:bg-[#0B0B0C] p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-black/55 dark:text-white/60">
                  <MapPin size={13} className="text-[#FF5A36]" />
                  {t('Address')} · {tData(venue.area || 'Bangkok')}
                </span>
                <p className="mt-1 text-xs sm:text-sm font-bold text-[#0B0B0C] dark:text-white leading-relaxed">
                  {venue.address ||
                    `${venue.name}, ${tData(venue.area || 'Bangkok')}, ${t('Thailand')}`}
                </p>
                {venue.description && (
                  <p className="mt-1.5 text-xs text-black/60 dark:text-white/65">
                    {venue.description}
                  </p>
                )}
              </div>

              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start sm:self-center rounded-xl border border-[#FF5A36]/40 bg-[#FFF2EF] dark:bg-[#FF5A36]/15 px-4 py-2.5 text-xs font-extrabold text-[#D93814] dark:text-[#FF785A] transition hover:bg-[#FF5A36] hover:text-white"
              >
                {t('Open in Google Maps')}
                <ExternalLink size={13} />
              </a>
            </div>
          </div>

          {/* 2. FACILITIES */}
          <div>
            <h3 className="text-[11px] font-black uppercase tracking-wider text-black/60 dark:text-white/65">
              {t('Facilities')}
            </h3>
            {facilities.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {facilities.map((f) => (
                  <span
                    key={f}
                    className="inline-flex items-center gap-1.5 rounded-full border border-black/12 dark:border-white/15 bg-[#FAFAFA] dark:bg-[#1C1C20] px-3 py-1.5 text-xs font-semibold text-[#0B0B0C] dark:text-white"
                  >
                    <Check size={12} className="text-[#FF5A36]" />
                    {tData(f)}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-black/55 dark:text-white/60">
                {t('Standard court amenities included.')}
              </p>
            )}
          </div>

          {/* 3. WIDE BOOKING FORM */}
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-black/10 dark:border-white/12 bg-[#FAFAFA] dark:bg-[#0B0B0C] p-4 sm:p-6 space-y-6"
          >
            {/* Header + Date Picker + Hourly Price */}
            <div className="flex flex-col gap-3 border-b border-black/10 dark:border-white/12 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-lg font-black tracking-tight text-[#0B0B0C] dark:text-white">
                  {t('Select Slots')}
                </h3>
                <p className="text-xs text-black/55 dark:text-white/60">
                  {t('Tap one or multiple hourly slots below')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 rounded-xl border border-black/15 dark:border-white/20 bg-white dark:bg-[#1C1C20] px-3 py-2 text-xs font-bold text-[#0B0B0C] dark:text-white focus-within:border-[#FF5A36]">
                  <Calendar size={14} className="text-[#FF5A36]" />
                  <input
                    type="date"
                    value={date}
                    min={dateLabel(today)}
                    onChange={(e) => setDate(e.target.value)}
                    className="bg-transparent text-xs font-extrabold text-[#0B0B0C] dark:text-white outline-none [color-scheme:light] dark:[color-scheme:dark]"
                  />
                </label>

                <div className="rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#1C1C20] px-3.5 py-2 text-right">
                  <b className="text-base sm:text-lg font-black text-[#0B0B0C] dark:text-white">
                    {money(venue.price)}
                  </b>
                  <span className="text-[11px] font-semibold text-black/55 dark:text-white/60">
                    {t('/hr/court')}
                  </span>
                </div>
              </div>
            </div>

            {/* HORIZONTAL TIMESLOTS */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-black/60 dark:text-white/65">
                  {t('Time Slot(s)')}
                </span>
                {loadingAvailability ? (
                  <span className="text-[11px] font-semibold text-black/50 dark:text-white/55">
                    {t('Checking availability...')}
                  </span>
                ) : (
                  <span className="rounded-full border border-[#FF5A36]/30 bg-[#FFF2EF] dark:bg-[#FF5A36]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#D93814] dark:text-[#FF785A]">
                    {t('Multi-select active')}
                  </span>
                )}
              </div>

              <div className="flex gap-2.5 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 sm:overflow-visible sm:pb-0">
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
                      className={`min-w-[132px] sm:min-w-0 shrink-0 snap-start rounded-xl border px-3 py-3 text-center transition flex flex-col items-center justify-center ${
                        isFull
                          ? 'border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.04] text-black/40 dark:text-white/35 cursor-not-allowed line-through'
                          : isSelected
                          ? 'border-[#0B0B0C] dark:border-[#FF5A36] bg-[#0B0B0C] dark:bg-[#FF5A36] text-white shadow-sm'
                          : 'border-black/12 dark:border-white/15 bg-white dark:bg-[#1C1C20] text-[#0B0B0C] dark:text-white hover:border-[#FF5A36]'
                      }`}
                    >
                      <span className="text-xs font-extrabold whitespace-nowrap">
                        {slot} {isSelected && '✓'}
                      </span>
                      <span
                        className={`mt-1 text-[10px] font-semibold ${
                          isSelected
                            ? 'text-white/90'
                            : 'text-black/55 dark:text-white/60'
                        }`}
                      >
                        {isFull
                          ? t('Full')
                          : remaining === 1
                          ? t('1 court left')
                          : t('{n} courts left', { n: remaining })}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[10px] font-medium text-black/50 dark:text-white/55 sm:hidden">
                {t('Swipe horizontally to view all time slots →')}
              </p>
            </div>

            {/* COURTS COUNT + FAST BOOKING ACCOUNT / GUEST INFO */}
            <div className="grid gap-4 border-t border-black/10 dark:border-white/12 pt-5 md:grid-cols-[260px_1fr]">
              {/* Number of Courts */}
              <div className="flex items-center justify-between rounded-2xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#1C1C20] p-4">
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-[#0B0B0C] dark:text-white">
                    {t('Number of Courts')}
                  </label>
                  <span className="mt-0.5 block text-[11px] font-medium text-black/55 dark:text-white/60">
                    {t('Max {n} available', { n: maxAvailableCourts })}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={courtCount <= 1}
                    onClick={() => setCourtCount((prev) => Math.max(1, prev - 1))}
                    aria-label={t('Decrease courts')}
                    className="grid h-9 w-9 place-items-center rounded-xl border border-black/20 dark:border-white/25 bg-[#FAFAFA] dark:bg-[#141416] text-[#0B0B0C] dark:text-white hover:border-[#FF5A36] hover:text-[#FF5A36] disabled:opacity-35 transition"
                  >
                    <Minus size={14} strokeWidth={2.5} />
                  </button>
                  <span className="w-6 text-center text-sm font-black text-[#0B0B0C] dark:text-white">
                    {courtCount}
                  </span>
                  <button
                    type="button"
                    disabled={
                      courtCount >= maxAvailableCourts || maxAvailableCourts === 0
                    }
                    onClick={() =>
                      setCourtCount((prev) =>
                        Math.min(maxAvailableCourts, prev + 1)
                      )
                    }
                    aria-label={t('Increase courts')}
                    className="grid h-9 w-9 place-items-center rounded-xl border border-black/20 dark:border-white/25 bg-[#FAFAFA] dark:bg-[#141416] text-[#0B0B0C] dark:text-white hover:border-[#FF5A36] hover:text-[#FF5A36] disabled:opacity-35 transition"
                  >
                    <Plus size={14} strokeWidth={2.5} />
                  </button>
                </div>
              </div>

              {/* Account Credentials OR Guest Information */}
              <div className="rounded-2xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#1C1C20] p-4">
                {user ? (
                  <div className="flex h-full items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#FF5A36]">
                        <Sparkles size={11} /> {t('Fast Booking · Account Linked')}
                      </p>
                      <p className="mt-1 truncate text-sm font-extrabold text-[#0B0B0C] dark:text-white">
                        {user.user_metadata?.full_name ||
                          user.email?.split('@')[0]}
                      </p>
                      <p className="truncate text-xs text-black/60 dark:text-white/65">
                        {user.email}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#FF5A36] px-3 py-1 text-[11px] font-black text-white">
                      ✓ {t('Ready')}
                    </span>
                  </div>
                ) : (
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-wider text-[#0B0B0C] dark:text-white">
                      {t('Guest Information')}
                    </p>
                    <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        placeholder={t('Full name *')}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full rounded-xl border border-black/20 dark:border-white/20 bg-[#FAFAFA] dark:bg-[#141416] px-3.5 py-2.5 text-xs font-semibold text-[#0B0B0C] dark:text-white placeholder:text-black/45 dark:placeholder:text-white/45 outline-none focus:border-[#FF5A36]"
                      />
                      <input
                        type="email"
                        required
                        placeholder={t('Email address *')}
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        className="w-full rounded-xl border border-black/20 dark:border-white/20 bg-[#FAFAFA] dark:bg-[#141416] px-3.5 py-2.5 text-xs font-semibold text-[#0B0B0C] dark:text-white placeholder:text-black/45 dark:placeholder:text-white/45 outline-none focus:border-[#FF5A36]"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs font-bold text-red-600 dark:text-red-400">
                {tError(errorMsg)}
              </p>
            )}

            {/* HIGH-CONTRAST TOTAL FEE + CONFIRM BOOKING CTA */}
            <div className="flex flex-col gap-3 rounded-2xl border border-black/12 dark:border-[#FF5A36]/35 bg-[#FFF2EF] dark:bg-[#1C1C20] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold text-black/70 dark:text-white/75">
                  {totalHours === 1 ? t('1 hr') : t('{n} hrs', { n: totalHours })} ×{' '}
                  {courtCount === 1 ? t('1 court') : t('{n} courts', { n: courtCount })} ·{' '}
                  {t('{price}/hr', { price: money(venue.price) })}
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-sm font-black text-[#0B0B0C] dark:text-white">
                    {t('Total Fee:')}
                  </span>
                  <span className="text-xl font-black text-[#D93814] dark:text-[#FF6B4A]">
                    {money(totalPrice)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={!isFormValid || submitting}
                className="w-full sm:w-auto rounded-xl bg-[#FF5A36] px-7 py-3.5 text-xs sm:text-sm font-black text-white shadow-lg shadow-[#FF5A36]/25 transition hover:bg-[#E54724] disabled:bg-black/15 disabled:text-black/50 dark:disabled:bg-white/12 dark:disabled:text-white/55 disabled:shadow-none disabled:cursor-not-allowed"
              >
                {submitting
                  ? t('Processing...')
                  : !isFormValid && !user
                  ? t('Enter Name & Email to Book ({price})', { price: money(totalPrice) })
                  : t('Confirm Booking ({price})', { price: money(totalPrice) })}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}