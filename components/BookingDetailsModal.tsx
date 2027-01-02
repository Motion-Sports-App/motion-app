'use client';

import { useEffect, useState } from 'react';
import { MapPin, Minus, Plus, X } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { money } from '@/lib/constants';
import {
  describeAmount,
  getCourts,
  getSlotTime,
  splitCourts,
  type CancelItem,
  type CancelRequest,
} from '@/lib/courtBookings';
import type { Venue } from '@/lib/data';
import type { Booking } from '@/lib/services/bookingService';
import { bangkokNow, hasSlotStarted } from '@/lib/slots';

const STEP_BUTTON =
  'grid h-10 w-10 place-items-center rounded-full border border-black/15 dark:border-white/20 transition hover:border-red-600 hover:text-red-600 disabled:pointer-events-none disabled:opacity-30';

/** One checkout: every hour and court in it, and a way to ask the venue to cancel any number of them. */
export default function BookingDetailsModal({
  rows,
  venue,
  isSignedIn,
  request,
  onRequest,
  onWithdraw,
  onClose,
}: {
  rows: Booking[];
  venue?: Venue;
  isSignedIn: boolean;
  /** The booking's open request, or the last one the venue declined. */
  request?: CancelRequest;
  /** These resolve to false when they didn't work. */
  onRequest: (items: CancelItem[], amount: string) => Promise<boolean>;
  onWithdraw: (id: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const { language, t, tData, tBooking, tDate } = useLanguage();
  // How many courts to cancel in each hour, by booking code
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [isBusy, setIsBusy] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, isBusy]);

  const now = bangkokNow();
  const hours = rows.map((b) => ({
    booking: b,
    // Guests' bookings don't say which courts they are
    courts: b.courtCount ? getCourts(b.time, b.courtCount) : [],
    isCancelled: b.status === 'Cancelled',
    hasStarted: hasSlotStarted(b.date, b.time, now),
  }));
  const pending = request?.status === 'pending' ? request : undefined;
  // One request at a time, so nothing can be chosen while the venue decides
  const open = isSignedIn && !pending ? hours.filter((h) => !h.isCancelled && !h.hasStarted) : [];
  const picked = open
    .map((h) => ({
      code: h.booking.id,
      slot: h.booking.time,
      of: h.courts.length,
      courts: splitCourts(h.courts, counts[h.booking.id] ?? 0).cancel,
    }))
    .filter((p) => p.courts.length > 0);
  const isAllPicked = open.every((h) => counts[h.booking.id] === h.courts.length);
  const amount = describeAmount(language, picked);

  const choose = (next: Record<string, number>) => {
    setCounts(next);
    setHasFailed(false);
  };

  const handleRequest = async () => {
    setIsBusy(true);
    setHasFailed(false);
    const isSent = await onRequest(
      picked.map(({ code, courts, of }) => ({ code, count: courts.length, of })),
      amount
    );
    if (isSent) return; // the page closes this window
    setCounts({});
    setHasFailed(true);
    setIsBusy(false);
  };

  const handleWithdraw = async () => {
    if (!pending) return;
    setIsBusy(true);
    setHasFailed(!(await onWithdraw(pending.id)));
    setIsBusy(false);
  };

  const [first] = rows;
  const total = rows
    .filter((b) => b.status !== 'Cancelled')
    .reduce((sum, b) => sum + b.price, 0);
  const address = venue?.address || venue?.location;

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onClick={() => !isBusy && onClose()}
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
            disabled={isBusy}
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

          {request && (
            <div
              role="status"
              className="mt-5 rounded-2xl border border-[#FF5A36]/40 bg-[#FFF2EF] dark:bg-[#FF5A36]/15 p-4 text-sm"
            >
              <p className="font-extrabold">
                {pending
                  ? t('Waiting for the venue to approve')
                  : t('The venue declined your request to cancel')}
              </p>
              <p className="mt-0.5 text-black/65 dark:text-white/70">
                {describeAmount(language, request.parts)}
                {pending && <> · {t('Your courts stay booked until then.')}</>}
              </p>
            </div>
          )}

          {open.length > 0 && (
            <p className="mt-5 rounded-2xl bg-black/5 px-4 py-3 text-xs font-semibold leading-relaxed dark:bg-white/10">
              {t('The venue may decline your request, depending on how close to your booking time you cancel.')}
            </p>
          )}

          {open.length > 0 && (
            <div className="mt-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-extrabold">{t('Choose how many courts to cancel')}</p>
                <p className="mt-0.5 text-xs text-black/55 dark:text-white/60">
                  {t('The highest court numbers are cancelled first.')}{' '}
                  {t('The venue has to approve, and your courts stay booked until then.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  choose(
                    isAllPicked
                      ? {}
                      : Object.fromEntries(open.map((h) => [h.booking.id, h.courts.length]))
                  )
                }
                disabled={isBusy}
                className="shrink-0 text-xs font-bold text-[#FF5A36] underline"
              >
                {isAllPicked ? t('Clear') : t('Select all')}
              </button>
            </div>
          )}

          <ul className="mt-3 divide-y divide-black/10 dark:divide-white/10 rounded-2xl border border-black/10 dark:border-white/10">
            {hours.map((h) => {
              const canCancel = open.includes(h);
              const count = canCancel ? counts[h.booking.id] ?? 0 : 0;
              const cancel =
                pending?.parts.find((p) => p.code === h.booking.id)?.courts ??
                splitCourts(h.courts, count).cancel;
              const setCount = (n: number) => choose({ ...counts, [h.booking.id]: n });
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
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      {h.courts.map((court) => (
                        <span
                          key={court}
                          className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                            cancel.includes(court)
                              ? 'bg-red-600 text-white line-through'
                              : 'bg-black/5 dark:bg-white/10'
                          }`}
                        >
                          {t('Court {n}', { n: court })}
                        </span>
                      ))}
                    </div>
                    {canCancel && (
                      <div
                        role="group"
                        aria-label={`${getSlotTime(h.booking.time)}: ${t('Choose how many courts to cancel')}`}
                        className="flex shrink-0 items-center gap-1"
                      >
                        <button
                          type="button"
                          aria-label={t('Cancel fewer courts')}
                          onClick={() => setCount(count - 1)}
                          disabled={count === 0 || isBusy}
                          className={STEP_BUTTON}
                        >
                          <Minus size={16} />
                        </button>
                        <span aria-live="polite" className="w-8 text-center text-sm font-black">
                          {count}
                        </span>
                        <button
                          type="button"
                          aria-label={t('Cancel more courts')}
                          onClick={() => setCount(count + 1)}
                          disabled={count === h.courts.length || isBusy}
                          className={STEP_BUTTON}
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    )}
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

        {(open.length > 0 || pending || hasFailed || !isSignedIn) && (
          <div className="border-t border-black/10 dark:border-white/10 p-5">
            {hasFailed && (
              <p role="alert" className="mb-3 text-sm font-bold text-red-600 dark:text-red-400">
                {t("That didn't go through. The booking may have changed, so please check it and try again.")}
              </p>
            )}
            {!isSignedIn ? (
              <p className="text-sm text-black/60 dark:text-white/65">
                {t('To cancel, sign in with the email you booked with, or contact the venue.')}
              </p>
            ) : pending ? (
              <button
                type="button"
                onClick={handleWithdraw}
                disabled={isBusy}
                className="w-full rounded-full border border-black/15 dark:border-white/20 px-5 py-3.5 text-sm font-black transition hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50"
              >
                {t('Withdraw request')}
              </button>
            ) : (
              open.length > 0 && (
                <button
                  type="button"
                  onClick={handleRequest}
                  disabled={picked.length === 0 || isBusy}
                  className="w-full rounded-full bg-red-600 px-5 py-3.5 text-sm font-black text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-black/10 disabled:text-black/50 dark:disabled:bg-white/10 dark:disabled:text-white/50"
                >
                  {isBusy
                    ? t('Sending...')
                    : picked.length === 0
                    ? t('Choose how many courts to cancel')
                    : t('Ask to cancel {amount}', { amount })}
                </button>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}
