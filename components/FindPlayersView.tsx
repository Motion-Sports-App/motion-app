'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Flame,
  MapPin,
  MessageSquarePlus,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import DefaultAvatar from '@/components/DefaultAvatar';
import { SPORTS_LIST } from '@/lib/constants';
import {
  socialService,
  type CommunityPost,
  type Friendship,
} from '@/lib/services/socialService';
import type { UserProfile } from '@/lib/services/profileService';
import type { Venue } from '@/lib/data';

export type LobbyDraftPrefill = {
  venueId?: string;
  venueName?: string;
  sport?: string;
  area?: string;
  date?: string;
  timeSlot?: string;
  content?: string;
};

const SKILL_FILTERS = ['All', 'Casual', 'Intermediate', 'Club', 'Competitive'] as const;

const DEFAULT_AREAS = [
  'All Areas',
  'Phaya Thai',
  'Sukhumvit',
  'Chatuchak',
  'Rama 9',
  'Bang Na',
  'Thong Lo',
  'Salaya',
];

function timeAgo(iso: string) {
  const diffSec = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function FindPlayersView({
  user,
  profile,
  venues,
  prefillLobby,
  onClearPrefill,
  onBack,
  onAuthModalOpen,
  onOpenVenue,
  onOpenProfile,
}: {
  user: any;
  profile: UserProfile | null;
  venues: Venue[];
  prefillLobby?: LobbyDraftPrefill | null;
  onClearPrefill?: () => void;
  onBack: () => void;
  onAuthModalOpen: () => void;
  onOpenVenue?: (venue: Venue) => void;
  onOpenProfile?: () => void;
}) {
  const [centerTab, setCenterTab] = useState<'feed' | 'players'>('feed');
  const [loading, setLoading] = useState(true);

  const [players, setPlayers] = useState<UserProfile[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSport, setSelectedSport] = useState<string>('All sports');
  const [selectedLevel, setSelectedLevel] = useState<string>('All');
  const [selectedArea, setSelectedArea] = useState<string>('All Areas');
  const [onlyOpenToMatch, setOnlyOpenToMatch] = useState<boolean>(false);

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [postType, setPostType] = useState<'lobby' | 'general'>('lobby');
  const [postSport, setPostSport] = useState<string>('Badminton');
  const [postLevel, setPostLevel] = useState<string>('Intermediate');
  const [postArea, setPostArea] = useState<string>('Sukhumvit');
  const [postVenueId, setPostVenueId] = useState<string>('');
  const [postDate, setPostDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  });
  const [postTimeSlot, setPostTimeSlot] = useState<string>('19:00 - 21:00');
  const [postSpotsTotal, setPostSpotsTotal] = useState<number>(4);
  const [postContent, setPostContent] = useState<string>('');
  const [postGearTag, setPostGearTag] = useState<string>('');
  const [submittingPost, setSubmittingPost] = useState(false);

  // Player Profile & Gear Drawer state
  const [inspectedPlayer, setInspectedPlayer] = useState<UserProfile | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const loadAllSocialData = useCallback(async () => {
    setLoading(true);
    const [allPlayers, allPosts, myFriendships] = await Promise.all([
      socialService.getAllPlayers(),
      socialService.getCommunityPosts(),
      user?.id ? socialService.getFriendships(user.id) : Promise.resolve([]),
    ]);
    setPlayers(allPlayers);
    setPosts(allPosts);
    setFriendships(myFriendships);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    loadAllSocialData();
  }, [loadAllSocialData]);

  // Handle post-booking "Post to Find Players" prefill shortcut
  useEffect(() => {
    if (!prefillLobby) return;
    setCenterTab('feed');
    setComposerOpen(true);
    setPostType('lobby');
    if (prefillLobby.sport) setPostSport(prefillLobby.sport);
    if (prefillLobby.area) setPostArea(prefillLobby.area);
    if (prefillLobby.venueId) setPostVenueId(prefillLobby.venueId);
    if (prefillLobby.date) setPostDate(prefillLobby.date);
    if (prefillLobby.timeSlot) setPostTimeSlot(prefillLobby.timeSlot);
    if (prefillLobby.content) {
      setPostContent(prefillLobby.content);
    } else if (prefillLobby.venueName) {
      setPostContent(
        `Court booked at ${prefillLobby.venueName}! Looking for players to join our session.`
      );
    }
    onClearPrefill?.();
  }, [prefillLobby, onClearPrefill]);

  const playersById = useMemo(() => {
    const map = new Map<string, UserProfile>();
    players.forEach((p) => map.set(p.id, p));
    return map;
  }, [players]);

  const availableAreas = useMemo(() => {
    const set = new Set<string>(DEFAULT_AREAS);
    venues.forEach((v) => {
      if (v.area?.trim()) set.add(v.area.trim());
    });
    players.forEach((p) => {
      if (p.home_area?.trim()) set.add(p.home_area.trim());
    });
    return Array.from(set);
  }, [venues, players]);

  // Friendship helpers
  const getFriendshipWith = (otherUserId: string): Friendship | undefined => {
    if (!user?.id) return undefined;
    return friendships.find(
      (f) =>
        (f.requester_id === user.id && f.addressee_id === otherUserId) ||
        (f.addressee_id === user.id && f.requester_id === otherUserId)
    );
  };

  const incomingRequests = useMemo(() => {
    if (!user?.id) return [];
    return friendships.filter(
      (f) => f.addressee_id === user.id && f.status === 'pending'
    );
  }, [friendships, user?.id]);

  const acceptedFriends = useMemo(() => {
    if (!user?.id) return [];
    return friendships
      .filter((f) => f.status === 'accepted')
      .map((f) => {
        const friendId =
          f.requester_id === user.id ? f.addressee_id : f.requester_id;
        return {
          friendship: f,
          profile: playersById.get(friendId),
          friendId,
        };
      });
  }, [friendships, user?.id, playersById]);

  // "Active at Your Venues" / Crew suggestions
  const suggestedPlayers = useMemo(() => {
    const myArea = (profile?.home_area || '').trim().toLowerCase();
    const mySport = (profile?.sports?.[0]?.sport || '').trim().toLowerCase();

    return players
      .filter((p) => {
        if (user?.id && p.id === user.id) return false;
        if (getFriendshipWith(p.id)) return false;
        return true;
      })
      .sort((a, b) => {
        const aScore =
          (myArea && a.home_area?.toLowerCase().includes(myArea) ? 2 : 0) +
          (mySport &&
          a.sports?.some((s) => s.sport.toLowerCase() === mySport)
            ? 2
            : 0) +
          (a.open_to_match ? 1 : 0);
        const bScore =
          (myArea && b.home_area?.toLowerCase().includes(myArea) ? 2 : 0) +
          (mySport &&
          b.sports?.some((s) => s.sport.toLowerCase() === mySport)
            ? 2
            : 0) +
          (b.open_to_match ? 1 : 0);
        return bScore - aScore;
      })
      .slice(0, 4);
  }, [players, user?.id, profile, friendships]);

  // Filtered Posts
  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      const sportOk =
        selectedSport === 'All sports' ||
        post.sport.toLowerCase() === selectedSport.toLowerCase();
      const levelOk =
        selectedLevel === 'All' ||
        post.skill_level === 'All' ||
        post.skill_level.toLowerCase() === selectedLevel.toLowerCase();
      const areaOk =
        selectedArea === 'All Areas' ||
        post.area.toLowerCase().includes(selectedArea.toLowerCase());
      const text = [
        post.author_name,
        post.content,
        post.venue_name || '',
        post.sport,
        post.gear_tag || '',
      ]
        .join(' ')
        .toLowerCase();
      const queryOk = !q || text.includes(q);
      return sportOk && levelOk && areaOk && queryOk;
    });
  }, [posts, searchQuery, selectedSport, selectedLevel, selectedArea]);

  // Filtered Players (including Gear Bag search!)
  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return players.filter((p) => {
      if (onlyOpenToMatch && !p.open_to_match) return false;

      const sportOk =
        selectedSport === 'All sports' ||
        p.sports?.some((s) => s.sport.toLowerCase() === selectedSport.toLowerCase());

      const levelOk =
        selectedLevel === 'All' ||
        p.sports?.some((s) => s.level.toLowerCase() === selectedLevel.toLowerCase());

      const areaOk =
        selectedArea === 'All Areas' ||
        (p.home_area && p.home_area.toLowerCase().includes(selectedArea.toLowerCase()));

      const searchable = [
        p.display_name,
        p.full_name,
        p.bio,
        p.home_area,
        ...(p.gear || []),
        ...(p.sports || []).map((s) => `${s.sport} ${s.level}`),
      ]
        .join(' ')
        .toLowerCase();

      const queryOk = !q || searchable.includes(q);
      return sportOk && levelOk && areaOk && queryOk;
    });
  }, [
    players,
    searchQuery,
    selectedSport,
    selectedLevel,
    selectedArea,
    onlyOpenToMatch,
  ]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onAuthModalOpen();
      return;
    }
    if (!postContent.trim()) return;

    setSubmittingPost(true);
    const chosenVenue = venues.find((v) => String(v.id) === String(postVenueId));
    const authorName =
      profile?.display_name ||
      profile?.full_name ||
      user.email?.split('@')[0] ||
      'Player';

    const res = await socialService.createPost({
      author_id: user.id,
      author_name: authorName,
      author_avatar: profile?.avatar_url || '',
      post_type: postType,
      sport: postSport,
      skill_level: postLevel,
      area: chosenVenue?.area || postArea,
      venue_id: chosenVenue ? String(chosenVenue.id) : null,
      venue_name: chosenVenue ? chosenVenue.name : null,
      game_date: postType === 'lobby' ? postDate : null,
      time_slot: postType === 'lobby' ? postTimeSlot : null,
      spots_total: postType === 'lobby' ? postSpotsTotal : 1,
      content: postContent,
      gear_tag: postGearTag || null,
    });

    setSubmittingPost(false);
    if (!res.success) {
      alert(`Could not publish post: ${res.error}`);
      return;
    }

    setPostContent('');
    setPostGearTag('');
    setComposerOpen(false);
    await loadAllSocialData();
  };

  const handleAddFriend = async (targetUserId: string) => {
    if (!user) {
      onAuthModalOpen();
      return;
    }
    setBusyActionId(targetUserId);
    const res = await socialService.sendFriendRequest(user.id, targetUserId);
    if (res.success) {
      const updated = await socialService.getFriendships(user.id);
      setFriendships(updated);
    }
    setBusyActionId(null);
  };

  const handleRespondFriend = async (
    friendshipId: string,
    status: 'accepted' | 'declined'
  ) => {
    if (!user) return;
    setBusyActionId(friendshipId);
    await socialService.respondToFriendRequest(friendshipId, status);
    const updated = await socialService.getFriendships(user.id);
    setFriendships(updated);
    setBusyActionId(null);
  };

  const handleJoinLobby = async (post: CommunityPost) => {
    if (!user) {
      onAuthModalOpen();
      return;
    }
    setBusyActionId(post.id);
    const myName =
      profile?.display_name ||
      profile?.full_name ||
      user.email?.split('@')[0] ||
      'Player';
    await socialService.requestJoinLobby(
      post.id,
      user.id,
      myName,
      profile?.avatar_url || ''
    );
    await loadAllSocialData();
    setBusyActionId(null);
  };

  const handleInvitePlayerToGame = (targetPlayer: UserProfile) => {
    if (!user) {
      onAuthModalOpen();
      return;
    }
    setInspectedPlayer(null);
    setCenterTab('feed');
    setComposerOpen(true);
    setPostType('lobby');
    const sharedSport = targetPlayer.sports?.[0]?.sport || 'Badminton';
    setPostSport(sharedSport);
    if (targetPlayer.home_area) setPostArea(targetPlayer.home_area);
    setPostContent(
      `Hey @${targetPlayer.display_name}, want to get a ${sharedSport} session going? Looking for players to fill the court!`
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className="mx-auto min-h-[85vh] max-w-7xl px-5 py-8 lg:px-8 lg:py-10">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 flex items-center gap-2 text-sm font-bold text-black/55 dark:text-[#F7F8F4]/60 hover:text-black dark:hover:text-[#F7F8F4]"
      >
        <ArrowLeft size={17} /> Back to discovery
      </button>

      {/* HEADER BAR */}
      <div className="flex flex-col justify-between gap-4 border-b border-black/10 dark:border-white/10 pb-6 md:flex-row md:items-end">
        <div>
          <div className="mb-2.5 inline-flex items-center gap-2 rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-1.5 text-xs font-bold text-[#101310] dark:text-[#F7F8F4]">
            <Sparkles size={14} className="text-[#829e12] dark:text-[#d8ff3e]" />{' '}
            MOTION CLUBHOUSE
          </div>
          <h1 className="text-4xl font-black tracking-[-.06em] text-[#101310] dark:text-[#F7F8F4] sm:text-5xl">
            Find Players.
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-black/60 dark:text-[#F7F8F4]/65">
            Fill open court spots, discover local players by skill &amp; gear setup, and build your regular playing crew.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* CENTER VIEW SWITCHER */}
          <div className="inline-flex rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-1">
            <button
              type="button"
              onClick={() => setCenterTab('feed')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black transition ${
                centerTab === 'feed'
                  ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                  : 'text-black/60 dark:text-[#F7F8F4]/70 hover:text-black dark:hover:text-white'
              }`}
            >
              <Flame size={14} /> Open Lobbies &amp; Feed ({filteredPosts.length})
            </button>
            <button
              type="button"
              onClick={() => setCenterTab('players')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black transition ${
                centerTab === 'players'
                  ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                  : 'text-black/60 dark:text-[#F7F8F4]/70 hover:text-black dark:hover:text-white'
              }`}
            >
              <Users size={14} /> Players &amp; Gear ({filteredPlayers.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!user) {
                onAuthModalOpen();
                return;
              }
              setCenterTab('feed');
              setComposerOpen((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#d8ff3e] px-5 py-2.5 text-xs font-black text-[#101310] border border-black/15 shadow-sm transition hover:bg-[#cbf528]"
          >
            <MessageSquarePlus size={15} />
            {composerOpen ? 'Close Post' : 'Post Game / Update'}
          </button>
        </div>
      </div>

      {/* 3-COLUMN CLUBHOUSE GRID */}
      <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)_290px] items-start">
        {/* LEFT COLUMN: FILTERS & GEAR SEARCH */}
        <aside className="space-y-4 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wider text-[#101310] dark:text-[#F7F8F4]">
              Filter Clubhouse
            </h2>
            {(searchQuery ||
              selectedSport !== 'All sports' ||
              selectedLevel !== 'All' ||
              selectedArea !== 'All Areas' ||
              onlyOpenToMatch) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedSport('All sports');
                  setSelectedLevel('All');
                  setSelectedArea('All Areas');
                  setOnlyOpenToMatch(false);
                }}
                className="text-[11px] font-bold text-[#81971d] dark:text-[#d8ff3e] hover:underline"
              >
                Reset
              </button>
            )}
          </div>

          {/* SEARCH (NAME, COURT, OR RACKET/GEAR) */}
          <label className="flex items-center gap-2 rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2">
            <Search size={15} className="shrink-0 text-black/40 dark:text-[#F7F8F4]/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Player, venue, or gear..."
              className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-[#101310] dark:text-[#F7F8F4] outline-none"
            />
          </label>

          {/* SPORT */}
          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
              Sport
            </label>
            <select
              value={selectedSport}
              onChange={(e) => setSelectedSport(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
            >
              {SPORTS_LIST.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* AREA */}
          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
              Area / Neighborhood
            </label>
            <select
              value={selectedArea}
              onChange={(e) => setSelectedArea(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
            >
              {availableAreas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          {/* SKILL LEVEL PILLS */}
          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
              Skill Level
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {SKILL_FILTERS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSelectedLevel(lvl)}
                  className={`rounded-full px-3 py-1 text-[11px] font-black transition ${
                    selectedLevel === lvl
                      ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                      : 'bg-[#f7f8f4] dark:bg-[#0B0B0C] text-black/65 dark:text-[#F7F8F4]/70 border border-black/10 dark:border-white/10'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {centerTab === 'players' && (
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2.5 text-xs font-bold text-[#101310] dark:text-[#F7F8F4]">
              <span>Open to games only</span>
              <input
                type="checkbox"
                checked={onlyOpenToMatch}
                onChange={(e) => setOnlyOpenToMatch(e.target.checked)}
                className="h-4 w-4 accent-[#81971d]"
              />
            </label>
          )}

          {/* QUICK GEAR SETUP CALLOUT */}
          {user && onOpenProfile && (
            <div className="rounded-2xl border border-[#81971d]/30 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-3.5">
              <p className="text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                Your Gear Bag ({profile?.gear?.length || 0})
              </p>
              <p className="mt-0.5 text-[11px] text-black/55 dark:text-[#F7F8F4]/60">
                Add your rackets, shoes &amp; skill level so local players can match with you.
              </p>
              <button
                type="button"
                onClick={onOpenProfile}
                className="mt-2.5 text-[11px] font-black text-[#5d7112] dark:text-[#d8ff3e] hover:underline"
              >
                Edit Profile &amp; Gear →
              </button>
            </div>
          )}
        </aside>

        {/* CENTER COLUMN: OPEN LOBBIES FEED OR PLAYER & GEAR GRID */}
        <div className="space-y-5">
          {/* COMPOSER CARD */}
          {composerOpen && (
            <form
              onSubmit={handleCreatePost}
              className="rounded-3xl border-2 border-[#81971d]/40 dark:border-[#d8ff3e]/35 bg-white dark:bg-[#16171A] p-5 sm:p-6 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="inline-flex rounded-full bg-[#f7f8f4] dark:bg-[#0B0B0C] p-1 border border-black/10 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setPostType('lobby')}
                    className={`rounded-full px-3.5 py-1 text-xs font-black transition ${
                      postType === 'lobby'
                        ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                        : 'text-black/60 dark:text-[#F7F8F4]/65'
                    }`}
                  >
                    Open Game Lobby
                  </button>
                  <button
                    type="button"
                    onClick={() => setPostType('general')}
                    className={`rounded-full px-3.5 py-1 text-xs font-black transition ${
                      postType === 'general'
                        ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                        : 'text-black/60 dark:text-[#F7F8F4]/65'
                    }`}
                  >
                    Gear / General Post
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="rounded-full p-1 text-black/45 hover:text-black dark:text-white/50 dark:hover:text-white"
                >
                  <X size={17} />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[10px] font-black uppercase text-black/50 dark:text-[#F7F8F4]/55">
                    Sport
                  </label>
                  <select
                    value={postSport}
                    onChange={(e) => setPostSport(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                  >
                    {SPORTS_LIST.filter((s) => s.name !== 'All sports').map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase text-black/50 dark:text-[#F7F8F4]/55">
                    Level
                  </label>
                  <select
                    value={postLevel}
                    onChange={(e) => setPostLevel(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                  >
                    {SKILL_FILTERS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase text-black/50 dark:text-[#F7F8F4]/55">
                    Venue (optional)
                  </label>
                  <select
                    value={postVenueId}
                    onChange={(e) => {
                      setPostVenueId(e.target.value);
                      const v = venues.find((item) => String(item.id) === e.target.value);
                      if (v?.area) setPostArea(v.area);
                    }}
                    className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                  >
                    <option value="">Any / Flexible venue</option>
                    {venues.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.area})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {postType === 'lobby' && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[10px] font-black uppercase text-black/50 dark:text-[#F7F8F4]/55">
                      Date
                    </label>
                    <input
                      type="date"
                      value={postDate}
                      onChange={(e) => setPostDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase text-black/50 dark:text-[#F7F8F4]/55">
                      Time Slot
                    </label>
                    <input
                      type="text"
                      value={postTimeSlot}
                      onChange={(e) => setPostTimeSlot(e.target.value)}
                      placeholder="e.g. 19:00 - 21:00"
                      className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase text-black/50 dark:text-[#F7F8F4]/55">
                      Open Spots Needed
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={postSpotsTotal}
                      onChange={(e) => setPostSpotsTotal(Math.max(1, Number(e.target.value)))}
                      className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                    />
                  </div>
                </div>
              )}

              <textarea
                rows={3}
                required
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder={
                  postType === 'lobby'
                    ? 'e.g. Looking for 2 intermediate doubles players at Smash Arena tonight! Splitting court fee equally.'
                    : 'Share a racket/string review, tournament recap, or looking for a regular hitting partner...'
                }
                className="w-full rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-3.5 text-xs font-medium text-[#101310] dark:text-[#F7F8F4] outline-none"
              />

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <input
                  type="text"
                  value={postGearTag}
                  onChange={(e) => setPostGearTag(e.target.value)}
                  placeholder="Optional gear tag (e.g. Yonex Astrox 99 Pro)"
                  className="flex-1 rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2 text-xs font-semibold text-[#101310] dark:text-[#F7F8F4] outline-none"
                />
                <button
                  type="submit"
                  disabled={submittingPost}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-6 py-2.5 text-xs font-black text-[#d8ff3e] dark:text-[#101310] disabled:opacity-50"
                >
                  <Send size={13} />
                  {submittingPost ? 'Posting...' : 'Publish to Clubhouse'}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-12 text-center text-xs font-bold text-black/50 dark:text-[#F7F8F4]/60">
              Loading Motion Clubhouse...
            </div>
          ) : centerTab === 'feed' ? (
            filteredPosts.length > 0 ? (
              <div className="space-y-4">
                {filteredPosts.map((post) => {
                  const authorProfile = playersById.get(post.author_id);
                  const isAuthor = user?.id === post.author_id;
                  const approvedParticipants = post.participants.filter(
                    (p) => p.status === 'approved'
                  );
                  const pendingParticipants = post.participants.filter(
                    (p) => p.status === 'pending'
                  );
                  const myParticipation = user?.id
                    ? post.participants.find((p) => p.user_id === user.id)
                    : undefined;
                  const spotsRemaining = Math.max(
                    0,
                    post.spots_total - approvedParticipants.length
                  );
                  const linkedVenue = post.venue_id
                    ? venues.find((v) => String(v.id) === String(post.venue_id))
                    : undefined;

                  return (
                    <article
                      key={post.id}
                      className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-5 sm:p-6 shadow-sm"
                    >
                      {/* POST HEADER */}
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => authorProfile && setInspectedPlayer(authorProfile)}
                          className="flex items-center gap-3 text-left group"
                        >
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-black/15 dark:border-white/15 bg-[#9E9E9E]">
                            {post.author_avatar || authorProfile?.avatar_url ? (
                              <img
                                src={post.author_avatar || authorProfile?.avatar_url}
                                alt={post.author_name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <DefaultAvatar />
                            )}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-black text-[#101310] dark:text-[#F7F8F4] group-hover:underline">
                                {post.author_name}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                                  post.post_type === 'lobby'
                                    ? 'bg-[#d8ff3e] text-[#101310]'
                                    : 'bg-[#f7f8f4] dark:bg-[#0B0B0C] text-black/65 dark:text-[#F7F8F4]/70 border border-black/10 dark:border-white/10'
                                }`}
                              >
                                {post.post_type === 'lobby' ? 'Open Lobby' : 'Clubhouse Post'}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] font-semibold text-black/50 dark:text-[#F7F8F4]/55">
                              {post.sport} · {post.skill_level} · {post.area} ·{' '}
                              {timeAgo(post.created_at)}
                            </p>
                          </div>
                        </button>

                        {isAuthor && (
                          <button
                            type="button"
                            onClick={async () => {
                              await socialService.deletePost(post.id);
                              await loadAllSocialData();
                            }}
                            title="Delete post"
                            className="rounded-lg p-1.5 text-black/40 hover:bg-red-50 hover:text-red-600 dark:text-white/40 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>

                      {/* POST BODY */}
                      <p className="mt-3.5 text-sm leading-relaxed text-[#101310] dark:text-[#F7F8F4]">
                        {post.content}
                      </p>

                      {post.gear_tag && (
                        <div className="mt-3">
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-3 py-1 text-[11px] font-black text-[#5d7112] dark:text-[#d8ff3e]">
                            <Sparkles size={11} /> Gear: {post.gear_tag}
                          </span>
                        </div>
                      )}

                      {/* STRUCTURED LOBBY MATCH CARD */}
                      {post.post_type === 'lobby' && (
                        <div className="mt-4 rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-4">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="space-y-1 text-xs">
                              {post.venue_name && (
                                <div className="flex items-center gap-1.5 font-black text-[#101310] dark:text-[#F7F8F4]">
                                  <MapPin
                                    size={14}
                                    className="text-[#81971d] dark:text-[#d8ff3e]"
                                  />
                                  {linkedVenue && onOpenVenue ? (
                                    <button
                                      type="button"
                                      onClick={() => onOpenVenue(linkedVenue)}
                                      className="underline hover:opacity-75"
                                    >
                                      {post.venue_name}
                                    </button>
                                  ) : (
                                    <span>{post.venue_name}</span>
                                  )}
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/65">
                                {post.game_date && (
                                  <span className="inline-flex items-center gap-1">
                                    <Calendar size={13} /> {post.game_date}
                                  </span>
                                )}
                                {post.time_slot && (
                                  <span className="inline-flex items-center gap-1">
                                    <Clock size={13} /> {post.time_slot}
                                  </span>
                                )}
                                <span className="rounded-full bg-white dark:bg-[#16171A] px-2.5 py-0.5 font-black text-[#5d7112] dark:text-[#d8ff3e] border border-black/10 dark:border-white/10">
                                  {spotsRemaining}/{post.spots_total} spots left
                                </span>
                              </div>
                            </div>

                            {/* JOIN / LEAVE ACTION */}
                            {!isAuthor && (
                              <div className="shrink-0">
                                {myParticipation ? (
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`rounded-full px-3 py-1.5 text-[11px] font-black ${
                                        myParticipation.status === 'approved'
                                          ? 'bg-[#edf5d2] dark:bg-[#d8ff3e]/20 text-[#5d7112] dark:text-[#d8ff3e]'
                                          : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                      }`}
                                    >
                                      {myParticipation.status === 'approved'
                                        ? '✓ Spot Confirmed'
                                        : 'Request Sent'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        if (!user) return;
                                        await socialService.leaveLobby(post.id, user.id);
                                        await loadAllSocialData();
                                      }}
                                      className="text-[11px] font-bold text-red-600 dark:text-red-400 underline"
                                    >
                                      Leave
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={
                                      spotsRemaining === 0 || busyActionId === post.id
                                    }
                                    onClick={() => handleJoinLobby(post)}
                                    className="rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-4 py-2 text-xs font-black text-[#d8ff3e] dark:text-[#101310] transition hover:opacity-90 disabled:opacity-40"
                                  >
                                    {spotsRemaining === 0
                                      ? 'Lobby Full'
                                      : 'Request to Join'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* CONFIRMED PLAYERS & HOST APPROVAL QUEUE */}
                          {(approvedParticipants.length > 0 ||
                            (isAuthor && pendingParticipants.length > 0)) && (
                            <div className="mt-3 border-t border-black/10 dark:border-white/10 pt-3 space-y-2">
                              {approvedParticipants.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                  <span className="font-black text-black/55 dark:text-[#F7F8F4]/60">
                                    Confirmed:
                                  </span>
                                  {approvedParticipants.map((p) => (
                                    <span
                                      key={p.id}
                                      className="rounded-full bg-[#edf5d2] dark:bg-[#d8ff3e]/20 px-2.5 py-0.5 font-black text-[#5d7112] dark:text-[#d8ff3e]"
                                    >
                                      ✓ {p.user_name}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {isAuthor && pendingParticipants.length > 0 && (
                                <div className="space-y-1.5">
                                  <p className="text-[11px] font-black text-amber-700 dark:text-amber-300">
                                    Join Requests ({pendingParticipants.length}):
                                  </p>
                                  {pendingParticipants.map((req) => (
                                    <div
                                      key={req.id}
                                      className="flex items-center justify-between rounded-xl bg-white dark:bg-[#16171A] px-3 py-1.5 text-xs border border-black/10 dark:border-white/10"
                                    >
                                      <span className="font-bold text-[#101310] dark:text-[#F7F8F4]">
                                        {req.user_name}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await socialService.updateParticipantStatus(
                                              req.id,
                                              'approved'
                                            );
                                            await loadAllSocialData();
                                          }}
                                          className="rounded-lg bg-[#d8ff3e] px-2.5 py-1 text-[11px] font-black text-[#101310]"
                                        >
                                          Approve
                                        </button>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await socialService.updateParticipantStatus(
                                              req.id,
                                              'declined'
                                            );
                                            await loadAllSocialData();
                                          }}
                                          className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-black text-white"
                                        >
                                          Decline
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-3xl border border-dashed border-black/20 dark:border-white/15 bg-white dark:bg-[#16171A] p-12 text-center">
                <p className="text-3xl">🏸</p>
                <h3 className="mt-3 text-xl font-black text-[#101310] dark:text-[#F7F8F4]">
                  No open lobbies yet
                </h3>
                <p className="mt-1 text-xs text-black/55 dark:text-[#F7F8F4]/60">
                  Be the first to post an open game lobby or share your gear setup!
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      onAuthModalOpen();
                      return;
                    }
                    setComposerOpen(true);
                  }}
                  className="mt-4 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-5 py-2.5 text-xs font-black text-[#d8ff3e] dark:text-[#101310]"
                >
                  Create First Post
                </button>
              </div>
            )
          ) : /* PLAYER & GEAR DIRECTORY GRID */
          filteredPlayers.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {filteredPlayers.map((player) => {
                const isSelf = user?.id === player.id;
                const friendship = getFriendshipWith(player.id);

                return (
                  <article
                    key={player.id}
                    className="flex flex-col justify-between rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-black/25 dark:hover:border-white/25"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setInspectedPlayer(player)}
                          className="flex items-center gap-3 text-left min-w-0 group"
                        >
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-black/15 dark:border-white/15 bg-[#9E9E9E]">
                            {player.avatar_url ? (
                              <img
                                src={player.avatar_url}
                                alt={player.display_name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <DefaultAvatar />
                            )}
                          </div>
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-black text-[#101310] dark:text-[#F7F8F4] group-hover:underline">
                              {player.display_name}
                            </h3>
                            <p className="text-[11px] font-bold text-black/50 dark:text-[#F7F8F4]/55">
                              {player.home_area || 'Bangkok'} · {player.preferred_format}
                            </p>
                          </div>
                        </button>

                        {player.open_to_match && (
                          <span className="shrink-0 rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-2.5 py-0.5 text-[10px] font-black text-[#5d7112] dark:text-[#d8ff3e]">
                            Open to Play
                          </span>
                        )}
                      </div>

                      {player.bio && (
                        <p className="mt-3 line-clamp-2 text-xs text-black/65 dark:text-[#F7F8F4]/70">
                          {player.bio}
                        </p>
                      )}

                      {/* SPORTS & LEVELS */}
                      {player.sports && player.sports.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {player.sports.map((s) => (
                            <span
                              key={s.sport}
                              className="inline-flex items-center gap-1 rounded-full border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-2.5 py-0.5 text-[11px] font-bold text-[#101310] dark:text-[#F7F8F4]"
                            >
                              <Trophy
                                size={10}
                                className="text-[#81971d] dark:text-[#d8ff3e]"
                              />
                              {s.sport} · {s.level}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* GEAR BAG */}
                      <div className="mt-3">
                        <p className="text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                          Gear Bag
                        </p>
                        {player.gear && player.gear.length > 0 ? (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {player.gear.slice(0, 3).map((g) => (
                              <span
                                key={g}
                                className="rounded-lg bg-[#f7f8f4] dark:bg-[#0B0B0C] px-2 py-0.5 text-[11px] font-semibold text-black/75 dark:text-[#F7F8F4]/80 border border-black/5 dark:border-white/10"
                              >
                                {g}
                              </span>
                            ))}
                            {player.gear.length > 3 && (
                              <span className="text-[11px] font-bold text-black/45 dark:text-[#F7F8F4]/50">
                                +{player.gear.length - 3} more
                              </span>
                            )}
                          </div>
                        ) : (
                          <p className="mt-0.5 text-[11px] text-black/40 dark:text-[#F7F8F4]/45">
                            No gear listed yet
                          </p>
                        )}
                      </div>
                    </div>

                    {/* CARD FOOTER ACTIONS */}
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-black/10 dark:border-white/10 pt-3">
                      <button
                        type="button"
                        onClick={() => setInspectedPlayer(player)}
                        className="text-xs font-extrabold text-black/65 dark:text-[#F7F8F4]/75 hover:underline"
                      >
                        View Gear &amp; Bio
                      </button>

                      {!isSelf && (
                        <div className="flex items-center gap-1.5">
                          {friendship?.status === 'accepted' ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#edf5d2] dark:bg-[#d8ff3e]/20 px-3 py-1 text-[11px] font-black text-[#5d7112] dark:text-[#d8ff3e]">
                              <UserCheck size={12} /> Friends
                            </span>
                          ) : friendship?.status === 'pending' ? (
                            <span className="rounded-full bg-amber-100 dark:bg-amber-500/20 px-3 py-1 text-[11px] font-black text-amber-800 dark:text-amber-300">
                              {friendship.requester_id === user?.id
                                ? 'Requested'
                                : 'Pending'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busyActionId === player.id}
                              onClick={() => handleAddFriend(player.id)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-3.5 py-1.5 text-[11px] font-black text-[#d8ff3e] dark:text-[#101310]"
                            >
                              <UserPlus size={12} /> Add Friend
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-black/20 dark:border-white/15 bg-white dark:bg-[#16171A] p-12 text-center">
              <p className="text-3xl">👟</p>
              <h3 className="mt-3 text-xl font-black text-[#101310] dark:text-[#F7F8F4]">
                No players match those filters
              </h3>
              <p className="mt-1 text-xs text-black/55 dark:text-[#F7F8F4]/60">
                Try clearing your gear, sport, or neighborhood filter.
              </p>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: FRIENDS & CREW SIDEBAR */}
        <aside className="space-y-4">
          {/* PENDING FRIEND REQUESTS */}
          {user && incomingRequests.length > 0 && (
            <div className="rounded-3xl border border-[#81971d]/40 dark:border-[#d8ff3e]/35 bg-white dark:bg-[#16171A] p-5 shadow-sm">
              <h2 className="text-xs font-black uppercase tracking-wider text-[#81971d] dark:text-[#d8ff3e]">
                Friend Requests ({incomingRequests.length})
              </h2>
              <div className="mt-3 space-y-2.5">
                {incomingRequests.map((req) => {
                  const sender = playersById.get(req.requester_id);
                  return (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-[#f7f8f4] dark:bg-[#0B0B0C] p-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => sender && setInspectedPlayer(sender)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                          {sender?.display_name || 'Motion Player'}
                        </p>
                        <p className="truncate text-[10px] text-black/50 dark:text-[#F7F8F4]/55">
                          {sender?.sports?.[0]?.sport || 'Player'}
                        </p>
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleRespondFriend(req.id, 'accepted')}
                          className="grid h-7 w-7 place-items-center rounded-full bg-[#d8ff3e] text-[#101310]"
                          title="Accept"
                        >
                          <Check size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespondFriend(req.id, 'declined')}
                          className="grid h-7 w-7 place-items-center rounded-full bg-red-600 text-white"
                          title="Decline"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* FRIENDS LIST */}
          <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-black uppercase tracking-wider text-[#101310] dark:text-[#F7F8F4]">
                Friends &amp; Crew ({acceptedFriends.length})
              </h2>
              <button
                type="button"
                onClick={() => setCenterTab('players')}
                className="text-[11px] font-bold text-[#81971d] dark:text-[#d8ff3e] hover:underline"
              >
                Find more
              </button>
            </div>

            {!user ? (
              <div className="mt-3 rounded-2xl bg-[#f7f8f4] dark:bg-[#0B0B0C] p-4 text-center">
                <p className="text-xs text-black/60 dark:text-[#F7F8F4]/65">
                  Sign in to add playing partners and build your friends list.
                </p>
                <button
                  type="button"
                  onClick={onAuthModalOpen}
                  className="mt-3 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-4 py-1.5 text-[11px] font-black text-[#d8ff3e] dark:text-[#101310]"
                >
                  Sign In
                </button>
              </div>
            ) : acceptedFriends.length > 0 ? (
              <div className="mt-3 space-y-2.5">
                {acceptedFriends.map(({ friendship, profile: friendProf, friendId }) => (
                  <div
                    key={friendship.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-black/5 dark:border-white/5 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => friendProf && setInspectedPlayer(friendProf)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full bg-[#9E9E9E]">
                        {friendProf?.avatar_url ? (
                          <img
                            src={friendProf.avatar_url}
                            alt={friendProf.display_name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <DefaultAvatar />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                          {friendProf?.display_name || friendId.slice(0, 8)}
                        </p>
                        <p className="truncate text-[10px] text-black/50 dark:text-[#F7F8F4]/55">
                          {friendProf?.sports?.[0]
                            ? `${friendProf.sports[0].sport} · ${friendProf.sports[0].level}`
                            : friendProf?.home_area || 'Motion Player'}
                        </p>
                      </div>
                    </button>

                    {friendProf && (
                      <button
                        type="button"
                        onClick={() => handleInvitePlayerToGame(friendProf)}
                        className="rounded-lg bg-white dark:bg-[#16171A] border border-black/10 dark:border-white/10 px-2 py-1 text-[10px] font-black text-[#101310] dark:text-[#F7F8F4] hover:border-black/30"
                      >
                        Invite
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-black/45 dark:text-[#F7F8F4]/50">
                No friends added yet. Browse Players &amp; Gear to connect with local players!
              </p>
            )}
          </div>

          {/* ACTIVE IN YOUR AREA / SUGGESTED PLAYERS */}
          <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-5 shadow-sm">
            <h2 className="text-xs font-black uppercase tracking-wider text-[#101310] dark:text-[#F7F8F4]">
              Active Players Near You
            </h2>
            <div className="mt-3 space-y-2.5">
              {suggestedPlayers.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-[#f7f8f4] dark:bg-[#0B0B0C] p-2.5"
                >
                  <button
                    type="button"
                    onClick={() => setInspectedPlayer(p)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                      {p.display_name}
                    </p>
                    <p className="truncate text-[10px] text-black/50 dark:text-[#F7F8F4]/55">
                      {p.sports?.[0]?.sport || 'Badminton'} ·{' '}
                      {p.home_area || 'Bangkok'}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddFriend(p.id)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-2.5 py-1 text-[10px] font-black text-[#d8ff3e] dark:text-[#101310]"
                  >
                    <Plus size={11} /> Add
                  </button>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* PLAYER PROFILE & GEAR DRAWER MODAL */}
      {inspectedPlayer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setInspectedPlayer(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 sm:p-8 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-black/15 dark:border-white/15 bg-[#9E9E9E]">
                  {inspectedPlayer.avatar_url ? (
                    <img
                      src={inspectedPlayer.avatar_url}
                      alt={inspectedPlayer.display_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <DefaultAvatar />
                  )}
                </div>
                <div>
                  <h2 className="text-2xl font-black text-[#101310] dark:text-[#F7F8F4]">
                    {inspectedPlayer.display_name}
                  </h2>
                  <p className="text-xs font-bold text-black/55 dark:text-[#F7F8F4]/60">
                    {inspectedPlayer.home_area || 'Bangkok'} ·{' '}
                    {inspectedPlayer.handedness} · {inspectedPlayer.preferred_format}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setInspectedPlayer(null)}
                className="rounded-full p-1 text-black/45 hover:text-black dark:text-white/50 dark:hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            {inspectedPlayer.bio && (
              <p className="rounded-2xl bg-[#f7f8f4] dark:bg-[#0B0B0C] p-3.5 text-xs leading-relaxed text-black/75 dark:text-[#F7F8F4]/80">
                {inspectedPlayer.bio}
              </p>
            )}

            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                Sports &amp; Skill Levels
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(inspectedPlayer.sports || []).map((s) => (
                  <span
                    key={s.sport}
                    className="rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-3 py-1 text-xs font-black text-[#5d7112] dark:text-[#d8ff3e]"
                  >
                    {s.sport} · {s.level}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                Gear Setup ({inspectedPlayer.gear?.length || 0})
              </p>
              {inspectedPlayer.gear && inspectedPlayer.gear.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {inspectedPlayer.gear.map((item) => (
                    <span
                      key={item}
                      className="rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-1.5 text-xs font-bold text-[#101310] dark:text-[#F7F8F4]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-xs text-black/45 dark:text-[#F7F8F4]/50">
                  No gear added yet.
                </p>
              )}
            </div>

            {user?.id !== inspectedPlayer.id && (
              <div className="flex flex-wrap items-center gap-2.5 border-t border-black/10 dark:border-white/10 pt-4">
                {(() => {
                  const existing = getFriendshipWith(inspectedPlayer.id);
                  if (existing?.status === 'accepted') {
                    return (
                      <button
                        type="button"
                        onClick={async () => {
                          await socialService.removeFriendship(existing.id);
                          if (user?.id) {
                            setFriendships(await socialService.getFriendships(user.id));
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-red-200 dark:border-red-500/30 px-4 py-2 text-xs font-bold text-red-600 dark:text-red-400"
                      >
                        <UserMinus size={14} /> Remove Friend
                      </button>
                    );
                  }
                  if (existing?.status === 'pending') {
                    return (
                      <span className="rounded-full bg-amber-100 dark:bg-amber-500/20 px-4 py-2 text-xs font-black text-amber-800 dark:text-amber-300">
                        Friend Request Pending
                      </span>
                    );
                  }
                  return (
                    <button
                      type="button"
                      onClick={() => handleAddFriend(inspectedPlayer.id)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-5 py-2.5 text-xs font-black text-[#d8ff3e] dark:text-[#101310]"
                    >
                      <UserPlus size={14} /> Add Friend
                    </button>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => handleInvitePlayerToGame(inspectedPlayer)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-5 py-2.5 text-xs font-black text-[#101310] dark:text-[#F7F8F4]"
                >
                  <MessageSquarePlus size={14} /> Invite to Game
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}