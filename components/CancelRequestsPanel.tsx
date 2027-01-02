'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import { money } from '@/lib/constants';
import { describeAmount, withCourts, type CancelRequest } from '@/lib/courtBookings';
import { bookingService } from '@/lib/services/bookingService';

/** Cancellations players have asked for at one venue. Hidden when there are none. */
export default function CancelRequestsPanel({
  venueId,
  onApproved,
}: {
  venueId: string;
  onApproved: () => void;
}) {
  const { language, t, tData, tBooking, tDate } = useLanguage();
  const [requests, setRequests] = useState<CancelRequest[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const current = ++latestLoad.current;
    const loaded = await bookingService.getCancelRequests(venueId);
    if (loaded && current === latestLoad.current) setRequests(loaded);
  }, [venueId]);

  useEffect(() => {
    setRequests([]);
    setHasFailed(false);
    load();
    // New requests show up when the owner comes back to this tab
    window.addEventListener('focus', load);
    return () => {
      latestLoad.current++;
      window.removeEventListener('focus', load);
    };
  }, [load]);

  const decide = async (id: string, action: 'approve' | 'decline') => {
    setBusyId(id);
    setHasFailed(false);
    const isDone = await bookingService.decideCancelRequest(id, action);
    setHasFailed(!isDone);
    await load();
    setBusyId(null);
    if (action === 'approve') onApproved();
  };

  if (requests.length === 0 && !hasFailed) return null;

  return (
    <div className="mt-5 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-5 sm:p-6 shadow-sm">
      <h2 className="text-xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
        {t('Cancellation requests ({n})', { n: requests.length })}
      </h2>
      <p className="mt-0.5 text-xs text-black/50 dark:text-[#F7F8F4]/60">
        {t('These courts stay booked until you approve. The player is emailed your decision.')}
      </p>
      {hasFailed && (
        <p role="alert" className="mt-3 text-sm font-bold text-red-600 dark:text-red-400">
          {t("That didn't go through. The booking may have changed, so please check it and try again.")}
        </p>
      )}
      <ul className="mt-4 space-y-3">
        {requests.map((r) => (
          <li
            key={r.id}
            className="flex flex-col gap-3 rounded-2xl border border-black/10 dark:border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 text-[#101310] dark:text-[#F7F8F4]">
              <p className="font-extrabold [overflow-wrap:anywhere]">
                {tData(r.customerName || 'Walk-in')}
              </p>
              <p className="mt-0.5 text-sm font-bold">
                {t('Wants to cancel: {amount}', { amount: describeAmount(language, r.parts) })}
              </p>
              <p className="mt-1 text-xs text-black/60 dark:text-[#F7F8F4]/65">
                {tData(r.sport)} · {tDate(r.date)}
              </p>
              <ul className="mt-1 text-xs text-black/60 dark:text-[#F7F8F4]/65">
                {r.parts.map((p) => (
                  <li key={p.code}>{tBooking(withCourts(p.slot, p.courts))}</li>
                ))}
              </ul>
              <p className="mt-1 text-xs font-bold">
                {t('Refund if already paid: {price}', { price: money(r.value) })}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => decide(r.id, 'decline')}
                disabled={busyId !== null}
                className="min-h-10 flex-1 rounded-full border border-black/15 dark:border-white/20 px-5 text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50"
              >
                {t('Decline')}
              </button>
              <button
                type="button"
                onClick={() => decide(r.id, 'approve')}
                disabled={busyId !== null}
                className="min-h-10 flex-1 rounded-full bg-[#FF5A36] px-5 text-xs font-extrabold text-white transition hover:bg-[#E54724] disabled:opacity-50"
              >
                {t('Approve')}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
