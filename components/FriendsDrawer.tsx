'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { X, Search, UserMinus, Users, Loader2 } from 'lucide-react';
import DefaultAvatar from '@/components/DefaultAvatar';
import { useLanguage } from '@/components/LanguageProvider';
import { socialService, type PublicProfile } from '@/lib/services/socialService';

type FollowTab = 'following' | 'followers';

const EMPTY_LISTS: Record<FollowTab, PublicProfile[]> = {
  following: [],
  followers: [],
};

export default function FriendsDrawer({
  isOpen,
  onClose,
  userId,
  onOpenProfile,
  onFindPlayers,
}: {
  isOpen: boolean;
  onClose: () => void;
  userId?: string | null;
  onOpenProfile?: (id: string) => void;
  onFindPlayers?: () => void;
}) {
  const { t, tData, tError } = useLanguage();
  const [tab, setTab] = useState<FollowTab>('following');
  const [loading, setLoading] = useState(false);
  const [lists, setLists] = useState(EMPTY_LISTS);
  const [error, setError] = useState<unknown>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !userId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setLists(EMPTY_LISTS);

    Promise.all([
      socialService.getFollowing(userId),
      socialService.getFollowers(userId),
    ])
      .then(([following, followers]) => {
        if (!cancelled) setLists({ following, followers });
      })
      .catch((err) => !cancelled && setError(err))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [isOpen, userId]);

  const handleRemove = useCallback(
    async (profileId: string) => {
      if (!userId) return;
      setRemovingId(profileId);
      setError(null);
      try {
        if (tab === 'following') await socialService.unfollow(userId, profileId);
        else await socialService.unfollow(profileId, userId);
        setLists((prev) => ({
          ...prev,
          [tab]: prev[tab].filter((p) => p.id !== profileId),
        }));
      } catch (err) {
        setError(err);
      } finally {
        setRemovingId(null);
      }
    },
    [tab, userId]
  );

  if (!isOpen) return null;

  const people = lists[tab];
  const removeLabel = tab === 'following' ? t('Unfollow') : t('Remove follower');

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-sm flex-col border-l border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Users size={18} className="text-[#FF5A36]" />
            <h2 className="text-base font-black text-[#0B0B0C] dark:text-white">
              {t('Friends')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close')}
            className="rounded-full bg-black/5 dark:bg-white/10 p-2 text-black/60 hover:text-black dark:text-white/70 dark:hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1.5 border-b border-black/10 dark:border-white/10 px-4 py-2.5">
          {(
            [
              { key: 'following', label: t('Following') },
              { key: 'followers', label: t('Followers') },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-black transition ${
                tab === item.key
                  ? 'bg-[#FF5A36] text-white'
                  : 'text-black/60 dark:text-white/65 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              {item.label} ({lists[item.key].length})
            </button>
          ))}
        </div>

        {/* List Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {error ? (
            <p role="alert" className="px-2.5 py-2 text-xs font-bold text-red-600 dark:text-red-400">
              {tError(error)}
            </p>
          ) : null}

          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 size={22} className="animate-spin text-[#FF5A36]" />
            </div>
          ) : people.length > 0 ? (
            people.map((profile) => (
              <div
                key={profile.id}
                className="flex items-center justify-between gap-2 rounded-2xl p-2.5 transition hover:bg-black/5 dark:hover:bg-white/5"
              >
                <button
                  type="button"
                  onClick={() => {
                    onOpenProfile?.(profile.id);
                    onClose();
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-black/10 dark:border-white/10 bg-[#9E9E9E]">
                    {profile.avatar_url ? (
                      <img
                        src={profile.avatar_url}
                        alt={profile.display_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <DefaultAvatar />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-black text-[#0B0B0C] dark:text-white">
                      {profile.display_name}
                    </p>
                    <p className="truncate text-[10px] text-black/50 dark:text-white/55">
                      {tData(profile.sports[0]?.sport || 'Motion Player')}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(profile.id)}
                  disabled={removingId === profile.id}
                  title={removeLabel}
                  aria-label={removeLabel}
                  className="rounded-full p-2 text-black/40 hover:bg-red-500/10 hover:text-red-500 disabled:opacity-40 dark:text-white/40"
                >
                  <UserMinus size={14} />
                </button>
              </div>
            ))
          ) : error ? null : (
            <p className="py-10 text-center text-xs font-bold text-black/50 dark:text-white/55">
              {tab === 'following'
                ? t("You're not following anyone yet.")
                : t('No followers yet.')}
            </p>
          )}
        </div>

        {/* Following happens on a player's profile, found through Motion Feed search */}
        {onFindPlayers && (
          <div className="border-t border-black/10 dark:border-white/10 p-4">
            <button
              type="button"
              onClick={() => {
                onFindPlayers();
                onClose();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FF5A36] py-2.5 text-xs font-black text-white transition hover:bg-[#E54724]"
            >
              <Search size={14} /> {t('Search players on Motion Feed')}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
