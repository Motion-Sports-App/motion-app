'use client';

import { useEffect, useRef, useState } from 'react';
import { Ban, Check, Flag, Loader2, MoreHorizontal, X } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import {
  REPORT_REASONS,
  moderationService,
  type ReportReason,
} from '@/lib/services/moderationService';

/** The "⋯" menu for reporting and blocking a player. */
export default function PlayerActionsMenu({
  currentUserId,
  playerId,
  playerName,
  isBlocked,
  onBlockChange,
}: {
  currentUserId: string;
  playerId: string;
  playerName: string;
  isBlocked: boolean;
  onBlockChange: () => void;
}) {
  const { t, tError } = useLanguage();
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleToggleBlock = async () => {
    setOpen(false);
    if (
      !isBlocked &&
      !window.confirm(
        t("Block {name}? You won't see each other on Motion Feed, and neither of you can follow or message the other.", {
          name: playerName,
        })
      )
    ) {
      return;
    }
    try {
      if (isBlocked) await moderationService.unblock(currentUserId, playerId);
      else await moderationService.block(currentUserId, playerId);
      onBlockChange();
    } catch (err) {
      alert(tError(err));
    }
  };

  const item =
    'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-red-600 transition hover:bg-red-500/10 dark:text-red-400';

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={t('More options')}
        title={t('More options')}
        className="rounded-full p-2 text-black/60 transition hover:bg-black/5 dark:text-white/70 dark:hover:bg-white/10"
      >
        <MoreHorizontal size={18} />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-20 mt-1 w-44 rounded-2xl border border-black/10 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-[#141416]">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setReporting(true);
            }}
            className={item}
          >
            <Flag size={14} /> {t('Report')}
          </button>
          <button type="button" onClick={handleToggleBlock} className={item}>
            <Ban size={14} /> {isBlocked ? t('Unblock') : t('Block')}
          </button>
        </div>
      )}

      {reporting && (
        <ReportModal
          currentUserId={currentUserId}
          playerId={playerId}
          playerName={playerName}
          canBlock={!isBlocked}
          onClose={(blocked) => {
            setReporting(false);
            if (blocked) onBlockChange();
          }}
        />
      )}
    </div>
  );
}

function ReportModal({
  currentUserId,
  playerId,
  playerName,
  canBlock,
  onClose,
}: {
  currentUserId: string;
  playerId: string;
  playerName: string;
  canBlock: boolean;
  onClose: (blocked: boolean) => void;
}) {
  const { t, tData, tError } = useLanguage();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) return;
    setSaving(true);
    setError(null);
    try {
      await moderationService.report(currentUserId, playerId, reason, details);
      if (canBlock && alsoBlock) {
        await moderationService.block(currentUserId, playerId);
        setBlocked(true);
      }
      setSent(true);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={() => onClose(blocked)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Report {name}', { name: playerName })}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-3xl border border-black/10 bg-white p-5 text-[#0B0B0C] shadow-2xl dark:border-white/10 dark:bg-[#141416] dark:text-white"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 truncate text-base font-black">
            {t('Report {name}', { name: playerName })}
          </h2>
          <button
            type="button"
            onClick={() => onClose(blocked)}
            aria-label={t('Close')}
            className="rounded-full bg-black/5 p-2 text-black/60 hover:text-black dark:bg-white/10 dark:text-white/70 dark:hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        {sent ? (
          <div className="py-8 text-center">
            <Check size={32} className="mx-auto text-[#FF5A36]" />
            <p className="mt-3 text-sm font-bold">
              {t('Thanks. The Motion team will review your report.')}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-3">
            <p className="text-xs text-black/55 dark:text-white/60">
              {t("Your report is private. We won't tell them who reported them.")}
            </p>

            <div className="mt-3 space-y-1">
              {REPORT_REASONS.map((r) => (
                <label
                  key={r.value}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-2 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <input
                    type="radio"
                    name="report-reason"
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                    className="h-4 w-4 accent-[#FF5A36]"
                  />
                  {tData(r.label)}
                </label>
              ))}
            </div>

            <textarea
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={t('Add details (optional)')}
              aria-label={t('Add details (optional)')}
              className="mt-2 w-full resize-none rounded-2xl border border-black/15 bg-transparent p-3 text-xs outline-none focus:border-[#FF5A36] dark:border-white/15"
            />

            {canBlock && (
              <label className="mt-2 flex cursor-pointer items-center gap-2.5 px-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={alsoBlock}
                  onChange={(e) => setAlsoBlock(e.target.checked)}
                  className="h-4 w-4 accent-[#FF5A36]"
                />
                {t('Also block this player')}
              </label>
            )}

            {error ? (
              <p role="alert" className="mt-3 text-xs font-bold text-red-600 dark:text-red-400">
                {tError(error)}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={!reason || saving}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FF5A36] py-2.5 text-xs font-black text-white transition hover:bg-[#E54724] disabled:opacity-40"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              {t('Send report')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
