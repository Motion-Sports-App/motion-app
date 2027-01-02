'use client';

import { useEffect, useState } from 'react';
import { Check, MapPin, X } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { money } from '@/lib/constants';
import { describeAmount, getCourts, getSlotTime } from '@/lib/courtBookings';
import type { Venue } from '@/lib/data';
import type { Booking } from '@/lib/services/bookingService';
import { bangkokNow, hasSlotStarted } from '@/lib/slots';

export type CancelItem = { code: string; courts: number[] };

/** One checkout: every hour and court in it, and a way to cancel some or all of them. */
export default function BookingDetailsModal({
  rows,
  venue,
  isSignedIn,
  onCancel,
  onClose,
}: {
  rows: Booking[];
  venue?: Venue;
  isSignedIn: boolean;
  /** Resolves to false when not everything could be cancelled. */
  onCancel: (items: CancelItem[], amount: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const { language, t, tData, tBooking, tDate } = useLanguage();
  // Chosen courts, as "booking code|court"
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [isCancelling, setIsCancelling] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isCancelling) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, isCancelling]);

  const now = bangkokNow();
  const hours = rows.map((b) => ({
    booking: b,
    // Guests' bookings don't say which courts they are
    courts: b.courtCount ? getCourts(b.time, b.courtCount) : [],
    isCancelled: b.status === 'Cancelled',
    hasStarted: hasSlotStarted(b.date, b.time, now),
  }));
  const open = isSignedIn ? hours.filter((h) => !h.isCancelled && !h.hasStarted) : [];
  const allKeys = open.flatMap((h) => h.courts.map((c) => `${h.booking.id}|${c}`));
  const picked = open
    .map((h) => ({
      code: h.booking.id,
      slot: h.booking.time,
      courts: h.courts.filter((c) => chosen.has(`${h.booking.id}|${c}`)),
    }))
    .filter((p) => p.courts.length > 0);
  const isAllPicked = allKeys.length > 0 && allKeys.every((key) => chosen.has(key));
  const amount = describeAmount(language, picked);

  const toggle = (keys: string[]) => {
    const next = new Set(chosen);
    const remove = keys.every((key) => next.has(key));
    keys.forEach((key) => (remove ? next.delete(key) : next.add(key)));
    setChosen(next);
    setHasFailed(false);
  };

  const handleCancel = async () => {
    setIsCancelling(true);
    setHasFailed(false);
    const done = await onCancel(
      picked.map(({ code, courts }) => ({ code, courts })),
      amount
    );
    if (done) return; // the page closes this window
    setChosen(new Set());
    setHasFailed(true);
    setIsCancelling(false);
  };

  const [first] = rows;
  const total = rows
    .filter((b) => b.status !== 'Cancelled')
    .reduce((sum, b) => sum + b.price, 0);
  const address = venue?.address || venue?.location;

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onClick={() => !isCancelling && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Booking details')}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] text-[#0B0B0C] dark:text-white shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-4 p-6 pb-4">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-wider text-[#FF5A36]">
              {tData(first.sport)}
            </p>
            <h2 className="mt-0.5 text-2xl font-black tracking-tight">{tBooking(first.venue)}</h2>
            <p className="mt-1 text-sm text-black/60 dark:text-white/65">{tDate(first.date)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isCancelling}
            aria-label={t('Close')}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-black/15 dark:border-white/20 transition hover:border-[#FF5A36] hover:text-[#FF5A36]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5">
          {address && (
            <p className="flex items-start gap-2 text-sm text-black/60 dark:text-white/65">
              <MapPin size={16} className="mt-0.5 shrink-0" />
              <span>
                {address}
                {venue?.google_maps_url && /^https?:\/\//i.test(venue.google_maps_url) && (
                  <a
                    href={venue.google_maps_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-2 whitespace-nowrap font-bold text-[#FF5A36] underline"
                  >
                    {t('Open in Google Maps')}
                  </a>
                )}
              </span>
            </p>
          )}

          {open.length > 0 && (
            <div className="mt-5 flex items-center justify-between gap-3">
              <p className="text-sm font-extrabold">{t('Choose the courts and hours to cancel')}</p>
              <button
                type="button"
                onClick={() => toggle(allKeys)}
                disabled={isCancelling}
                className="shrink-0 text-xs font-bold text-[#FF5A36] underline"
              >
                {isAllPicked ? t('Clear') : t('Select all')}
              </button>
            </div>
          )}

          <ul className="mt-3 divide-y divide-black/10 dark:divide-white/10 rounded-2xl border border-black/10 dark:border-white/10">
            {hours.map((h) => {
              const canCancel = open.includes(h);
              const keys = h.courts.map((c) => `${h.booking.id}|${c}`);
              return (
                <li key={h.booking.id} className={`p-4 ${h.isCancelled ? 'opacity-60' : ''}`}>
                  <div className="flex items-center justify-between gap-3">
                    <p className={`text-sm font-extrabold ${h.isCancelled ? 'line-through' : ''}`}>
                      {getSlotTime(h.booking.time)}
                    </p>
                    <p className="text-sm font-bold">
                      {h.isCancelled
                        ? t('Cancelled')
                        : h.hasStarted
                        ? t('Started')
                        : money(h.booking.price)}
                    </p>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {h.courts.map((court, i) => {
                      const isChosen = chosen.has(keys[i]);
                      return canCancel ? (
                        <button
                          key={court}
                          type="button"
                          aria-pressed={isChosen}
                          aria-label={`${getSlotTime(h.booking.time)}, ${t('Court {n}', { n: court })}`}
                          onClick={() => toggle([keys[i]])}
                          disabled={isCancelling}
                          className={`flex min-h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                            isChosen
                              ? 'border-red-600 bg-red-600 text-white'
                              : 'border-black/15 dark:border-white/20 hover:border-red-600'
                          }`}
                        >
                          {isChosen && <Check size={14} />}
                          {t('Court {n}', { n: court })}
                        </button>
                      ) : (
                        <span
                          key={court}
                          className="rounded-xl bg-black/5 dark:bg-white/10 px-3 py-2 text-xs font-bold"
                        >
                          {t('Court {n}', { n: court })}
                        </span>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-xs text-black/50 dark:text-white/55">
                    {t('Ref:')} <span className="font-mono">{h.booking.id}</span>
                  </p>
                </li>
              );
            })}
          </ul>

          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-black/60 dark:text-white/65">
              {first.createdAt &&
                t('Booked on {date}', {
                  date: tDate(bangkokNow(new Date(first.createdAt)).date),
                })}
            </span>
            <span className="font-black">{t('Total: {price}', { price: money(total) })}</span>
          </div>
        </div>

        {(open.length > 0 || hasFailed || !isSignedIn) && (
          <div className="border-t border-black/10 dark:border-white/10 p-5">
            {hasFailed && (
              <p role="alert" className="mb-3 text-sm font-bold text-red-600 dark:text-red-400">
                {t('Not everything could be cancelled. Please check what is still booked and try again.')}
              </p>
            )}
            {!isSignedIn ? (
              <p className="text-sm text-black/60 dark:text-white/65">
                {t('To cancel, sign in with the email you booked with, or contact the venue.')}
              </p>
            ) : (
              open.length > 0 && (
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={picked.length === 0 || isCancelling}
                  className="w-full rounded-full bg-red-600 px-5 py-3.5 text-sm font-black text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-black/10 disabled:text-black/50 dark:disabled:bg-white/10 dark:disabled:text-white/50"
                >
                  {isCancelling
                    ? t('Cancelling...')
                    : picked.length === 0
                    ? t('Choose the courts and hours to cancel')
                    : t('Cancel {amount}', { amount })}
                </button>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}
