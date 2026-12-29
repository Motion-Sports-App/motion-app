'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  X,
  Search,
  UserPlus,
  Check,
  UserMinus,
  Users,
  Loader2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import DefaultAvatar from '@/components/DefaultAvatar';
import { useLanguage } from '@/components/LanguageProvider';

interface FriendProfile {
  id: string;
  display_name: string;
  full_name: string;
  avatar_url: string;
  favorite_sport?: string;
}

interface FriendshipRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined';
}

export default function FriendsDrawer({
  isOpen,
  onClose,
  userId,
  onOpenProfile,
  onPendingCountChange,
}: {
  isOpen: boolean;
  onClose: () => void;
  userId?: string | null;
  onOpenProfile?: (id: string) => void;
  onPendingCountChange?: (count: number) => void;
}) {
  const { t, tData } = useLanguage();
  const [tab, setTab] = useState<'friends' | 'requests' | 'add'>('friends');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [friendships, setFriendships] = useState<FriendshipRow[]>([]);
  const [profiles, setProfiles] = useState<FriendProfile[]>([]);

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const [frRes, profRes] = await Promise.all([
        supabase
          .from('friendships')
          .select('id, requester_id, addressee_id, status')
          .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`),
        supabase
          .from('profiles')
          .select('id, display_name, full_name, avatar_url, favorite_sport')
          .limit(100),
      ]);

      const rows = (frRes.data || []) as FriendshipRow[];
      setFriendships(rows);

      const pendingIncoming = rows.filter(
        (r) => r.status === 'pending' && r.addressee_id === userId
      ).length;
      onPendingCountChange?.(pendingIncoming);

      setProfiles(
        (profRes.data || []).map((p: any) => ({
          id: String(p.id),
          display_name: p.display_name || p.full_name || 'Motion Player',
          full_name: p.full_name || p.display_name || '',
          avatar_url: p.avatar_url || '',
          favorite_sport: p.favorite_sport || '',
        }))
      );
    } finally {
      setLoading(false);
    }
  }, [userId, onPendingCountChange]);

  useEffect(() => {
    if (isOpen && userId) loadData();
  }, [isOpen, userId, loadData]);

  const profileMap = useMemo(() => {
    const map = new Map<string, FriendProfile>();
    profiles.forEach((p) => map.set(p.id, p));
    return map;
  }, [profiles]);

  const acceptedFriends = useMemo(() => {
    return friendships
      .filter((f) => f.status === 'accepted')
      .map((f) => ({
        friendshipId: f.id,
        profile: profileMap.get(
          f.requester_id === userId ? f.addressee_id : f.requester_id
        ),
      }))
      .filter(
        (item): item is { friendshipId: string; profile: FriendProfile } =>
          Boolean(item.profile)
      );
  }, [friendships, profileMap, userId]);

  const incomingRequests = useMemo(() => {
    return friendships
      .filter((f) => f.status === 'pending' && f.addressee_id === userId)
      .map((f) => ({
        friendshipId: f.id,
        profile: profileMap.get(f.requester_id),
      }))
      .filter(
        (item): item is { friendshipId: string; profile: FriendProfile } =>
          Boolean(item.profile)
      );
  }, [friendships, profileMap, userId]);

  // Only hide pending or accepted relationships from the Add tab
  const relatedIds = useMemo(() => {
    const set = new Set<string>();
    if (userId) set.add(userId);
    friendships
      .filter((f) => f.status !== 'declined')
      .forEach((f) => {
        set.add(f.requester_id);
        set.add(f.addressee_id);
      });
    return set;
  }, [friendships, userId]);

  const addCandidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles
      .filter((p) => !relatedIds.has(p.id))
      .filter((p) =>
        !q
          ? true
          : [p.display_name, p.full_name, p.favorite_sport]
              .filter(Boolean)
              .join(' ')
              .toLowerCase()
              .includes(q)
      );
  }, [profiles, relatedIds, search]);

  const sendRequest = async (targetId: string) => {
    if (!userId) return;

    const existing = friendships.find(
      (f) =>
        (f.requester_id === userId && f.addressee_id === targetId) ||
        (f.requester_id === targetId && f.addressee_id === userId)
    );

    if (existing?.status === 'declined') {
      await supabase
        .from('friendships')
        .update({
          requester_id: userId,
          addressee_id: targetId,
          status: 'pending',
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id);
    } else {
      await supabase
        .from('friendships')
        .insert([
          { requester_id: userId, addressee_id: targetId, status: 'pending' },
        ]);
    }

    loadData();
  };

  const acceptRequest = async (friendshipId: string) => {
    await supabase
      .from('friendships')
      .update({
        status: 'accepted',
        updated_at: new Date().toISOString(),
      })
      .eq('id', friendshipId);
    loadData();
  };

  const declineRequest = async (friendshipId: string) => {
    await supabase
      .from('friendships')
      .update({
        status: 'declined',
        updated_at: new Date().toISOString(),
      })
      .eq('id', friendshipId);
    loadData();
  };

  const removeFriendship = async (friendshipId: string) => {
    await supabase.from('friendships').delete().eq('id', friendshipId);
    loadData();
  };

  if (!isOpen) return null;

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
          {[
            { key: 'friends', label: `${t('Friends')} (${acceptedFriends.length})` },
            { key: 'requests', label: `${t('Requests')} (${incomingRequests.length})` },
            { key: 'add', label: t('Add') },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key as 'friends' | 'requests' | 'add')}
              className={`rounded-full px-3 py-1.5 text-xs font-black transition ${
                tab === item.key
                  ? 'bg-[#FF5A36] text-white'
                  : 'text-black/60 dark:text-white/65 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Search input on Add tab */}
        {tab === 'add' && (
          <div className="border-b border-black/10 dark:border-white/10 px-4 py-3">
            <div className="relative flex items-center">
              <Search
                size={15}
                className="pointer-events-none absolute left-3.5 text-black/45 dark:text-white/45"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('Search players...')}
                className="w-full rounded-full border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] py-2 pl-9 pr-4 text-xs font-semibold text-[#0B0B0C] dark:text-white outline-none focus:border-[#FF5A36]"
              />
            </div>
          </div>
        )}

        {/* List Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 size={22} className="animate-spin text-[#FF5A36]" />
            </div>
          ) : tab === 'friends' ? (
            acceptedFriends.length > 0 ? (
              acceptedFriends.map(({ friendshipId, profile }) => (
                <div
                  key={friendshipId}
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
                        {tData(profile.favorite_sport || 'Motion Player')}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFriendship(friendshipId)}
                    title={t('Remove friend')}
                    className="rounded-full p-2 text-black/40 hover:bg-red-500/10 hover:text-red-500 dark:text-white/40"
                  >
                    <UserMinus size={14} />
                  </button>
                </div>
              ))
            ) : (
              <p className="py-10 text-center text-xs font-bold text-black/50 dark:text-white/55">
                {t('No friends yet. Switch to Add to find players!')}
              </p>
            )
          ) : tab === 'requests' ? (
            incomingRequests.length > 0 ? (
              incomingRequests.map(({ friendshipId, profile }) => (
                <div
                  key={friendshipId}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-black/[0.03] dark:bg-[#0B0B0C] p-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-[#9E9E9E]">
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
                    <p className="truncate text-xs font-black text-[#0B0B0C] dark:text-white">
                      {profile.display_name}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => acceptRequest(friendshipId)}
                      className="rounded-full bg-[#FF5A36] p-1.5 text-white hover:bg-[#E54724]"
                      title={t('Accept')}
                    >
                      <Check size={14} strokeWidth={2.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => declineRequest(friendshipId)}
                      className="rounded-full bg-black/5 dark:bg-white/10 p-1.5 text-black/60 dark:text-white/70 hover:text-red-500"
                      title={t('Decline')}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-10 text-center text-xs font-bold text-black/50 dark:text-white/55">
                {t('No pending friend requests.')}
              </p>
            )
          ) : (
            addCandidates.map((profile) => (
              <div
                key={profile.id}
                className="flex items-center justify-between gap-2 rounded-2xl p-2.5 transition hover:bg-black/5 dark:hover:bg-white/5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-[#9E9E9E]">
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
                      {tData(profile.favorite_sport || 'Motion Player')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => sendRequest(profile.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FF5A36] px-3 py-1.5 text-[11px] font-black text-white transition hover:bg-[#E54724]"
                >
                  <UserPlus size={12} /> {t('Add')}
                </button>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}