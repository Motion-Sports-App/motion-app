'use client';

import { useState } from 'react';
import PlayerRow from '@/components/PlayerRow';
import { useLanguage } from '@/components/LanguageProvider';
import {
  REPORT_REASONS,
  moderationService,
  type PlayerReport,
  type ReportStatus,
} from '@/lib/services/moderationService';

/** Player reports in the HQ Control Center. */
export default function ReportsPanel({
  reports,
  error,
  loading,
  onChanged,
  onOpenProfile,
}: {
  reports: PlayerReport[];
  error: unknown;
  loading: boolean;
  onChanged: () => void;
  onOpenProfile: (id: string) => void;
}) {
  const { t, tData, tDate, tError } = useLanguage();
  const [tab, setTab] = useState<ReportStatus>('open');
  const [savingId, setSavingId] = useState<number | null>(null);
  const shown = reports.filter((r) => r.status === tab);

  const handleSetStatus = async (id: number, status: ReportStatus) => {
    setSavingId(id);
    try {
      await moderationService.setReportStatus(id, status);
      onChanged();
    } catch (err) {
      alert(tError(err));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="mt-6">
      <div className="flex items-center gap-6 border-b border-black/10 dark:border-white/10">
        {(
          [
            { key: 'open', label: t('Open reports') },
            { key: 'resolved', label: t('Resolved') },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`border-b-2 pb-3 text-xs font-black transition ${
              tab === item.key
                ? 'border-[#101310] text-[#101310] dark:border-[#d8ff3e] dark:text-[#F7F8F4]'
                : 'border-transparent text-black/45 hover:text-black dark:text-[#F7F8F4]/50 dark:hover:text-[#F7F8F4]'
            }`}
          >
            {item.label} ({reports.filter((r) => r.status === item.key).length})
          </button>
        ))}
      </div>

      {error ? (
        <p role="alert" className="mt-6 text-center text-xs font-bold text-red-600 dark:text-red-400">
          {tError(error)}
        </p>
      ) : shown.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-black/15 p-12 text-center text-xs font-bold text-black/45 dark:border-white/15 dark:text-[#F7F8F4]/50">
          {loading ? t('Loading HQ records...') : t('No reports here.')}
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {shown.map((r) => (
            <article
              key={r.id}
              className="flex flex-col gap-4 rounded-3xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#16171A] sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 flex-1 text-xs text-[#101310] dark:text-[#F7F8F4]">
                <div className="flex">
                  <PlayerRow
                    profile={r.reported}
                    subtitle={tData(REPORT_REASONS.find((x) => x.value === r.reason)?.label)}
                    onClick={() => onOpenProfile(r.reported.id)}
                  />
                </div>
                {r.details && (
                  <p className="mt-3 whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">
                    {r.details}
                  </p>
                )}
                <p className="mt-2 text-[11px] text-black/50 dark:text-[#F7F8F4]/55">
                  {t('Reported by {name}', {
                    name: r.reporter?.display_name ?? t('Deleted account'),
                  })}{' '}
                  · {tDate(new Date(r.created_at).toLocaleDateString('en-CA'))}
                </p>
              </div>
              <button
                type="button"
                disabled={savingId === r.id}
                onClick={() => handleSetStatus(r.id, r.status === 'open' ? 'resolved' : 'open')}
                className="shrink-0 rounded-xl border border-black/15 px-4 py-2 text-xs font-black text-[#101310] transition hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:text-[#F7F8F4] dark:hover:bg-white/10"
              >
                {r.status === 'open' ? t('Mark resolved') : t('Reopen')}
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
