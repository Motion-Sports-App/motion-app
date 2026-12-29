'use client';

import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import PlayerRow from '@/components/PlayerRow';
import { useLanguage } from '@/components/LanguageProvider';
import { socialService, type PublicProfile } from '@/lib/services/socialService';

export type FollowListKind = 'followers' | 'following';

export default function FollowListModal({
  playerId,
  kind,
  onClose,
  onOpenProfile,
}: {
  playerId: string;
  kind: FollowListKind;
  onClose: () => void;
  onOpenProfile: (id: string) => void;
}) {
  const { t, tError } = useLanguage();
  const [people, setPeople] = useState<PublicProfile[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const title = kind === 'followers' ? t('Followers') : t('Following');

  useEffect(() => {
    let cancelled = false;
    const request =
      kind === 'followers'
        ? socialService.getFollowers(playerId)
        : socialService.getFollowing(playerId);
    request
      .then((list) => !cancelled && setPeople(list))
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
    };
  }, [playerId, kind]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[70vh] w-full max-w-sm flex-col rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 px-5 py-4">
          <h2 className="text-base font-black text-[#0B0B0C] dark:text-white">{title}</h2>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label={t('Close')}
            className="rounded-full bg-black/5 dark:bg-white/10 p-2 text-black/60 hover:text-black dark:text-white/70 dark:hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="min-h-[140px] flex-1 overflow-y-auto p-3">
          {error ? (
            <p role="alert" className="py-10 text-center text-xs font-bold text-red-600 dark:text-red-400">
              {tError(error)}
            </p>
          ) : !people ? (
            <div className="flex justify-center py-10">
              <Loader2 size={22} className="animate-spin text-[#FF5A36]" />
            </div>
          ) : people.length > 0 ? (
            people.map((profile) => (
              <div
                key={profile.id}
                className="flex rounded-2xl p-2.5 transition hover:bg-black/5 dark:hover:bg-white/5"
              >
                <PlayerRow profile={profile} onClick={() => onOpenProfile(profile.id)} />
              </div>
            ))
          ) : (
            <p className="py-10 text-center text-xs font-bold text-black/50 dark:text-white/55">
              {kind === 'followers' ? t('No followers yet.') : t('Not following anyone yet.')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
