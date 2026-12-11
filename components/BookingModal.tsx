'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

// Generate confirmation code
const generateBookingCode = () =>
  'BK-' + Math.random().toString(36).substring(2, 8).toUpperCase();

interface BookingDetails {
  itemType: string;
  itemName: string;
  venueName?: string;
  venueId?: string;
  sport?: string;
  price: number;
  date: string;
  timeSlot: string;
}

export default function BookingModal({
  bookingDetails,
  onClose,
}: {
  bookingDetails: BookingDetails;
  onClose?: () => void;
}) {
  const [user, setUser] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<{
    full_name: string;
    phone: string;
    points: number;
  } | null>(null);
  const [fetchingAuth, setFetchingAuth] = useState(true);
  const [isVisible, setIsVisible] = useState(false);

  // Guest inputs
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [loading, setLoading] = useState(false);

  // Success state for in-modal Thank You screen
  const [isSuccess, setIsSuccess] = useState(false);
  const [confirmedCode, setConfirmedCode] = useState('');

  const bookingPrice = bookingDetails?.price || 180;
  const pointsToEarn = Math.floor(bookingPrice / 10);

  // Normalize date string to YYYY-MM-DD
  const formattedDate = bookingDetails?.date
    ? bookingDetails.date.includes('T')
      ? bookingDetails.date.split('T')[0]
      : bookingDetails.date
    : new Date().toISOString().split('T')[0];

  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsVisible(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    async function loadUserData() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        setUser(user);
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name, phone, points')
          .eq('id', user.id)
          .single();

        if (profile) setUserProfile(profile);
      }
      setFetchingAuth(false);
    }
    loadUserData();
  }, []);

  const handleClose = useCallback(() => {
    setIsVisible(false);
    setTimeout(() => {
      setIsSuccess(false);
      if (typeof onClose === 'function') {
        onClose();
      }
    }, 190);
  }, [onClose]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleClose]);

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    const bookingCode = generateBookingCode();

    const bookingPayload = {
      user_id: user ? user.id : null,
      booking_code: bookingCode,
      venue_id: bookingDetails.venueId || null,
      venue_name: bookingDetails.venueName || bookingDetails.itemName || 'Motion Arena',
      sport: bookingDetails.sport || 'Badminton',
      item_type: bookingDetails.itemType || 'court',
      item_name: bookingDetails.itemName || 'Badminton Court 1',
      booking_date: formattedDate,
      date: formattedDate,
      booking_time: bookingDetails.timeSlot,
      time_slot: bookingDetails.timeSlot,
      price: bookingPrice,
      total_amount: bookingPrice,
      status: 'confirmed',
      customer_name: user
        ? userProfile?.full_name || user.email?.split('@')[0] || 'Member'
        : guestName,
      customer_phone: user ? userProfile?.phone || 'N/A' : guestPhone,
      customer_email: user ? user.email : guestEmail || null,
      points_earned: user ? pointsToEarn : 0,
    };

    const { error } = await supabase.from('bookings').insert([bookingPayload]);

    setLoading(false);

    if (error) {
      console.error('Supabase Insert Error:', error);
      alert('Booking failed: ' + error.message);
    } else {
      setConfirmedCode(bookingCode);
      setIsSuccess(true);
    }
  }

  const formatTHB = (amount: number) =>
    new Intl.NumberFormat('th-TH', {
      style: 'currency',
      currency: 'THB',
      maximumFractionDigits: 0,
    }).format(amount);

  if (fetchingAuth) {
    return (
      <div
        onClick={handleClose}
        className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-all duration-200 ease-out ${
          isVisible
            ? 'bg-black/60 backdrop-blur-xs opacity-100'
            : 'bg-black/0 backdrop-blur-none opacity-0'
        }`}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={`rounded-2xl border border-transparent dark:border-white/10 bg-white dark:bg-[#16171A] p-6 shadow-xl text-center text-sm font-semibold text-[#101310] dark:text-[#F7F8F4] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isVisible
              ? 'translate-y-0 scale-100 opacity-100'
              : 'translate-y-4 scale-95 opacity-0'
          }`}
        >
          Loading reservation...
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={handleClose}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-all duration-200 ease-out ${
        isVisible
          ? 'bg-black/60 backdrop-blur-xs opacity-100'
          : 'bg-black/0 backdrop-blur-none opacity-0'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-3xl border border-transparent dark:border-white/10 bg-white dark:bg-[#16171A] p-6 shadow-2xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isVisible
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-4 scale-95 opacity-0'
        }`}
      >
        {isSuccess ? (
          <div className="text-center py-4 space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#d8ff3e] text-[#101310]">
              <span className="text-2xl font-bold">✓</span>
            </div>

            <h3 className="text-2xl font-black text-[#101310] dark:text-[#F7F8F4]">
              Booking Confirmed!
            </h3>
            <p className="text-xs text-gray-500 dark:text-[#F7F8F4]/60">
              Your reservation has been locked in successfully.
            </p>

            <div className="my-4 rounded-2xl border border-transparent dark:border-white/10 bg-gray-50 dark:bg-[#0B0B0C] p-4 text-xs space-y-2 text-left">
              <div className="flex justify-between border-b border-gray-200 dark:border-white/10 pb-2">
                <span className="text-gray-500 dark:text-[#F7F8F4]/60">Booking Reference:</span>
                <span className="font-extrabold text-[#101310] dark:text-[#F7F8F4] font-mono text-sm">
                  {confirmedCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-[#F7F8F4]/60">Venue / Item:</span>
                <span className="font-bold text-[#101310] dark:text-[#F7F8F4]">
                  {bookingDetails.itemName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-[#F7F8F4]/60">Date & Time:</span>
                <span className="font-bold text-[#101310] dark:text-[#F7F8F4]">
                  {formattedDate} @ {bookingDetails.timeSlot}
                </span>
              </div>
              {user && (
                <div className="flex justify-between text-[#22c55e] dark:text-[#d8ff3e] font-bold pt-1">
                  <span>Points Earned:</span>
                  <span>+{pointsToEarn} PTS</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="w-full rounded-full bg-[#101310] dark:bg-[#d8ff3e] py-3.5 text-sm font-black text-white dark:text-[#101310] hover:bg-gray-800 dark:hover:bg-[#c9f02e] transition"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between border-b border-gray-100 dark:border-white/10 pb-4">
              <div>
                <h3 className="text-xl font-black text-[#101310] dark:text-[#F7F8F4]">
                  Confirm Reservation
                </h3>
                <p className="text-sm font-bold text-gray-500 dark:text-[#F7F8F4]/60">
                  {bookingDetails.itemName} — {formatTHB(bookingPrice)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close booking modal"
                className="rounded-full bg-gray-100 dark:bg-[#0B0B0C] p-2 text-xs font-bold text-gray-500 dark:text-[#F7F8F4]/60 hover:bg-gray-200 dark:hover:bg-white/10 hover:text-black dark:hover:text-[#F7F8F4] transition"
              >
                ✕
              </button>
            </div>

            <div className="my-4 rounded-2xl border border-transparent dark:border-white/10 bg-gray-50 dark:bg-[#0B0B0C] p-3.5 text-xs text-gray-700 dark:text-[#F7F8F4]/80 space-y-1">
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-[#F7F8F4]/60">Date:</span>
                <span className="font-bold text-[#101310] dark:text-[#F7F8F4]">
                  {formattedDate}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-[#F7F8F4]/60">Time Slot:</span>
                <span className="font-bold text-[#101310] dark:text-[#F7F8F4]">
                  {bookingDetails.timeSlot}
                </span>
              </div>
            </div>

            <form onSubmit={handleConfirmBooking} className="space-y-4">
              {user ? (
                <div className="space-y-3">
                  <div className="rounded-2xl bg-[#d8ff3e]/20 dark:bg-[#d8ff3e]/15 border border-[#d8ff3e] dark:border-[#d8ff3e]/40 p-3.5 text-xs font-semibold text-[#101310] dark:text-[#F7F8F4]">
                    <div className="flex justify-between items-center">
                      <span>⚡ Member Fast-Checkout</span>
                      <span className="rounded-full bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] px-2 py-0.5 text-[10px] font-extrabold">
                        + {pointsToEarn} PTS
                      </span>
                    </div>
                    <p className="mt-1 text-gray-600 dark:text-[#F7F8F4]/70 text-[11px]">
                      Logged in as{' '}
                      <span className="font-bold text-[#101310] dark:text-[#F7F8F4]">
                        {user.email}
                      </span>
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-full bg-[#d8ff3e] py-3.5 text-sm font-black text-[#101310] transition hover:bg-[#c9f02e]"
                  >
                    {loading
                      ? 'Processing Reservation...'
                      : `Confirm & Book (${formatTHB(bookingPrice)})`}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-transparent dark:border-white/10 bg-gray-100 dark:bg-[#0B0B0C] p-3 text-xs text-gray-600 dark:text-[#F7F8F4]/70">
                    💡{' '}
                    <span className="font-bold text-[#101310] dark:text-[#F7F8F4]">
                      Guest Checkout.
                    </span>{' '}
                    Fill details to complete reservation.
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-[#F7F8F4]/70">
                      Booking Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="e.g. Somchai Jaidee"
                      className="mt-1 w-full rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#0B0B0C] p-2.5 text-sm text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-black dark:focus:border-[#d8ff3e]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-[#F7F8F4]/70">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="081-234-5678"
                      className="mt-1 w-full rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#0B0B0C] p-2.5 text-sm text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-black dark:focus:border-[#d8ff3e]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-[#F7F8F4]/70">
                      Email (Optional)
                    </label>
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="somchai@example.com"
                      className="mt-1 w-full rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#0B0B0C] p-2.5 text-sm text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-black dark:focus:border-[#d8ff3e]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-2 w-full rounded-full bg-[#101310] dark:bg-[#d8ff3e] py-3.5 text-sm font-black text-white dark:text-[#101310] transition hover:bg-gray-800 dark:hover:bg-[#c9f02e]"
                  >
                    {loading
                      ? 'Processing Reservation...'
                      : `Confirm & Book (${formatTHB(bookingPrice)})`}
                  </button>
                </div>
              )}
            </form>
          </>
        )}
      </div>
    </div>
  );
}