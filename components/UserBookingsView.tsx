'use client';

import { useCallback, useEffect, useState, useMemo } from 'react';
import { ArrowLeft, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, History } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import BookingDetailsModal from '@/components/BookingDetailsModal';
import { money } from '@/lib/constants';
import { getCourts, getHours, groupCheckouts, type CancelItem, type CancelRequest } from '@/lib/courtBookings';
import type { Venue } from '@/lib/data';
import { bookingService, type Booking } from '@/lib/services/bookingService';
import { bangkokNow, formatSlots } from '@/lib/slots';

/** True once the last hour has ended in Bangkok, where every venue is. */
function hasEnded(date: string, hours: string[]): boolean {
  const now = bangkokNow();
  if (date !== now.date) return date < now.date;
  return hours.length > 0 && hours.every((h) => (parseInt(h, 10) + 1) * 60 <= now.minutes);
}

/** What the list shows for one checkout. */
function summarize(rows: Booking[]) {
  const active = rows.filter((b) => b.status !== 'Cancelled');
  const isCancelled = active.length === 0;
  const shown = isCancelled ? rows : active;
  const hours = [...new Set(shown.flatMap((b) => getHours(b.time)))].sort();
  const [first] = shown;
  return {
    rows,
    key: first.id,
    first,
    isCancelled,
    isPast: hasEnded(first.date, hours),
    time: hours.length > 0 ? formatSlots(hours) : first.time,
    // Guests' bookings already have the number of courts in the venue's name
    courts: first.courtCount
      ? new Set(shown.flatMap((b) => getCourts(b.time, b.courtCount))).size
      : 0,
    price: shown.reduce((sum, b) => sum + b.price, 0),
    points: active.reduce((sum, b) => sum + (b.pointsEarned || 0), 0),
  };
}

export default function UserBookingsView({
  user,
  bookings,
  venues,
  onBack,
  onRequestCancel,
}: {
  user: any;
  bookings: Booking[];
  venues: Venue[];
  onBack: () => void;
  /** Resolves to false when the request couldn't be sent. */
  onRequestCancel: (items: CancelItem[]) => Promise<boolean>;
}) {
  const { t, tData, tBooking, tDate } = useLanguage();
  const [activeTab, setActiveTab] = useState<'upcoming' | 'past'>('upcoming');
  
  // State to track visible past bookings (starts at 5)
  const [pastLimit, setPastLimit] = useState(5);
  // Any booking code of the open entry, so it stays open while its hours change
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [requests, setRequests] = useState<CancelRequest[]>([]);
  const closeDetails = useCallback(() => setOpenCode(null), []);

  const entries = useMemo(
    () =>
      groupCheckouts(bookings, (b) => ({
        venueKey: b.venueId ?? b.venue,
        sport: b.sport,
        date: b.date,
        createdAt: b.createdAt,
        slot: b.time,
      }))
        .map(summarize)
        .reverse(), // newest first
    [bookings]
  );
  const upcomingBookings = entries.filter((e) => !e.isCancelled && !e.isPast);
  const pastBookings = entries.filter((e) => e.isCancelled || e.isPast);
  const totalPoints = entries.reduce((sum, e) => sum + e.points, 0);
  const openEntry = entries.find((e) => e.rows.some((b) => b.id === openCode));

  /** The open request for an entry, or else the last one the venue declined. */
  const findRequest = (rows: Booking[]) => {
    const own = requests.filter((r) => r.parts.some((p) => rows.some((b) => b.id === p.code)));
    return own.find((r) => r.status === 'pending') ?? own[own.length - 1];
  };

  const userId = user?.id;
  const loadRequests = useCallback(async () => {
    const loaded = userId ? await bookingService.getCancelRequests() : [];
    if (loaded) setRequests(loaded);
  }, [userId]);
  useEffect(() => {
    loadRequests();
  }, [loadRequests, bookings]);

  const handleRequest = async (items: CancelItem[], amount: string) => {
    setNotice('');
    const isSent = await onRequestCancel(items);
    await loadRequests();
    if (isSent) {
      setNotice(t('Request sent: {amount}. We will email you when the venue decides.', { amount }));
      setOpenCode(null);
    }
    return isSent;
  };

  const handleWithdraw = async (id: string) => {
    const isDone = await bookingService.decideCancelRequest(id, 'withdraw');
    await loadRequests();
    return isDone;
  };

  // Slice list if in "past" tab according to current pastLimit
  const displayedList =
    activeTab === 'upcoming' ? upcomingBookings : pastBookings.slice(0, pastLimit);

  const hasMorePast = activeTab === 'past' && pastLimit < pastBookings.length;

  return (
    <section className="mx-auto min-h-[75vh] max-w-4xl px-5 py-10 lg:px-8 lg:py-16">
      <button
        onClick={onBack}
        className="mb-7 flex items-center gap-2 text-sm font-bold text-black/55 dark:text-[#F7F8F4]/60 hover:text-black dark:hover:text-[#F7F8F4] transition"
      >
        <ArrowLeft size={17} /> {t('Back to discovery')}
      </button>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[.2em] text-[#81971d] dark:text-[#d8ff3e]">{t('PLAYER ACCOUNT')}</p>
          <h1 className="mt-1 text-4xl font-black tracking-[-.06em] text-[#101310] dark:text-[#F7F8F4]">{t('My Bookings')}</h1>
          <p className="mt-1 text-sm text-black/55 dark:text-[#F7F8F4]/60">{t('Manage your active reservations and game history.')}</p>
        </div>
        {user && (
          <span className="self-start sm:self-auto rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-4 py-2 text-xs font-black text-[#586c12] dark:text-[#d8ff3e] border border-[#d2e896] dark:border-[#d8ff3e]/30">
            ⚡ {t('Points: {n} PTS', { n: totalPoints })}
          </span>
        )}
      </div>

      {/* TABS */}
      <div className="mt-8 flex gap-3 border-b border-black/10 dark:border-white/10 pb-3">
        <button
          onClick={() => setActiveTab('upcoming')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
            activeTab === 'upcoming'
              ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-sm'
              : 'bg-white dark:bg-[#16171A] text-black/60 dark:text-[#F7F8F4]/70 hover:bg-black/5 dark:hover:bg-white/10 border border-black/10 dark:border-white/10'
          }`}
        >
          <CheckCircle2 size={15} />
          {t('Upcoming & Ongoing ({n})', { n: upcomingBookings.length })}
        </button>

        <button
          onClick={() => {
            setActiveTab('past');
            setPastLimit(5); // Reset limit back to 5 when switching tabs
          }}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
            activeTab === 'past'
              ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-sm'
              : 'bg-white dark:bg-[#16171A] text-black/60 dark:text-[#F7F8F4]/70 hover:bg-black/5 dark:hover:bg-white/10 border border-black/10 dark:border-white/10'
          }`}
        >
          <History size={15} />
          {t('Past & Cancelled')}
        </button>
      </div>

      {notice && (
        <p
          role="status"
          className="mt-5 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-5 py-3 text-sm font-bold text-[#101310] dark:text-[#F7F8F4]"
        >
          {notice}
        </p>
      )}

      {/* BOOKINGS LIST: one entry per checkout */}
      <div className="mt-6 overflow-hidden rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A]">
        {displayedList.length > 0 ? (
          <>
            <div className="divide-y divide-black/5 dark:divide-white/10">
              {displayedList.map(({ key, rows, first, isCancelled, isPast, time, courts, price }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setNotice('');
                    setOpenCode(key);
                  }}
                  className="flex w-full flex-col gap-3 p-5 text-left transition hover:bg-black/[0.03] dark:hover:bg-white/5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="block">
                    <span className="block text-[10px] font-black uppercase tracking-wider text-[#81971d] dark:text-[#d8ff3e]">
                      {tData(first.sport)}
                    </span>
                    <span className="mt-0.5 block text-base font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                      {tBooking(first.venue)}
                    </span>
                    <span className="mt-1 block text-xs text-black/50 dark:text-[#F7F8F4]/60">
                      {tDate(first.date)} · {tBooking(time)}
                      {courts > 0 && <> · {courts === 1 ? t('1 court') : t('{n} courts', { n: courts })}</>}
                    </span>
                  </span>

                  <span className="flex items-center gap-3">
                    <span
                      className={`rounded-full px-3 py-1 text-[10px] font-black ${
                        isCancelled
                          ? 'bg-red-100 dark:bg-red-500/20 text-red-600 dark:text-red-400'
                          : isPast
                          ? 'bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-[#F7F8F4]/70'
                          : 'bg-[#edf5d2] dark:bg-[#d8ff3e]/20 text-[#5d7112] dark:text-[#d8ff3e]'
                      }`}
                    >
                      {isCancelled
                        ? t('Cancelled')
                        : isPast
                        ? t('Completed')
                        : findRequest(rows)?.status === 'pending'
                        ? t('Cancellation requested')
                        : t('Confirmed')}
                    </span>
                    <b className="text-sm text-[#101310] dark:text-[#F7F8F4]">{money(price)}</b>
                    <span className="ml-auto flex items-center gap-1 text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 sm:ml-2">
                      {isCancelled || isPast ? t('View details') : t('View or cancel')}
                      <ChevronRight size={15} />
                    </span>
                  </span>
                </button>
              ))}
            </div>

            {/* LOAD MORE BUTTON */}
            {hasMorePast && (
              <div className="p-4 text-center border-t border-black/5 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C]">
                <button
                  onClick={() => setPastLimit((prev) => prev + 5)}
                  className="inline-flex items-center gap-2 rounded-full border border-black/15 dark:border-white/10 bg-white dark:bg-[#16171A] px-5 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/10"
                >
                  {t('Load More')} <ChevronDown size={14} />
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="p-12 text-center">
            <CalendarDays className="mx-auto text-black/25 dark:text-[#F7F8F4]/30" size={32} />
            <p className="mt-3 font-extrabold text-lg text-[#101310] dark:text-[#F7F8F4]">
              {activeTab === 'upcoming' ? t('No upcoming bookings') : t('No past bookings')}
            </p>
            <p className="mt-1 text-sm text-black/45 dark:text-[#F7F8F4]/60">
              {activeTab === 'upcoming'
                ? t('Explore available courts and lock in your next session!')
                : t('Your completed or cancelled reservations will show up here.')}
            </p>
            {activeTab === 'upcoming' && (
              <button
                onClick={onBack}
                className="mt-5 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-6 py-3 text-xs font-bold text-white dark:text-[#101310] hover:bg-[#30372a] dark:hover:bg-[#c9f02e] transition"
              >
                {t('Find a court')}
              </button>
            )}
          </div>
        )}
      </div>

      {openEntry && (
        <BookingDetailsModal
          key={openCode}
          rows={openEntry.rows}
          venue={venues.find((v) => String(v.id) === openEntry.first.venueId)}
          isSignedIn={Boolean(user)}
          request={findRequest(openEntry.rows)}
          onRequest={handleRequest}
          onWithdraw={handleWithdraw}
          onClose={closeDetails}
        />
      )}
    </section>
  );
}