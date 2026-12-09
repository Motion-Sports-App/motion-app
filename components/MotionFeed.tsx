'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Search,
  X,
  Heart,
  MessageCircle,
  Users,
  Calendar,
  Clock,
  MapPin,
  Trophy,
  Plus,
  Send,
  UserPlus,
  Check,
  Loader2,
  Sparkles,
  Image as ImageIcon,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import DefaultAvatar from '@/components/DefaultAvatar';

export interface LobbyDraftPrefill {
  venueId?: string | number;
  venueName?: string;
  sport?: string;
  date?: string;
  timeSlot?: string;
  area?: string;
  notes?: string;
}

export interface FeedPostItem {
  id: string;
  user_id: string | null;
  author_name: string;
  author_avatar?: string | null;
  sport?: string | null;
  venue_name?: string | null;
  content: string;
  image_url?: string | null;
  likes_count: number;
  liked_by: string[];
  comments: {
    id: string;
    author_name: string;
    text: string;
    created_at: string;
  }[];
  created_at: string;
}

export interface LfgGameInviteItem {
  id: string;
  host_id: string | null;
  host_name: string;
  host_avatar?: string | null;
  title?: string;
  sport: string;
  skill_level?: string;
  venue_name: string;
  area?: string;
  date: string;
  time_slot: string;
  spots_total: number;
  spots_taken: number;
  joined_user_ids: string[];
  notes?: string;
  created_at: string;
}

export interface FeedUserResult {
  id: string;
  display_name: string;
  full_name: string;
  avatar_url: string;
  bio: string;
  favorite_sport?: string;
  is_certified_coach?: boolean;
}

type FeedTabKey = 'all' | 'posts' | 'lfg' | 'users';

const FEED_TABS: { key: FeedTabKey; label: string }[] = [
  { key: 'all', label: 'For You' },
  { key: 'posts', label: 'Posts' },
  { key: 'lfg', label: 'LFG Squads' },
  { key: 'users', label: 'Players' },
];

const SPORTS_OPTIONS = [
  'Badminton',
  'Tennis',
  'Padel',
  'Pickleball',
  'Basketball',
  'Futsal',
  'Squash',
];

const formatRelativeTime = (isoDate?: string) => {
  if (!isoDate) return 'Just now';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString();
};

export default function MotionFeed({
  user,
  profile,
  venues = [],
  prefillLobby,
  onClearPrefill,
  onBack,
  onAuthModalOpen,
  onOpenVenue,
  onOpenProfile,
}: {
  user?: any;
  profile?: any;
  venues?: any[];
  prefillLobby?: LobbyDraftPrefill | null;
  onClearPrefill?: () => void;
  onBack?: () => void;
  onAuthModalOpen?: () => void;
  onOpenVenue?: (venue: any) => void;
  onOpenProfile?: (userId?: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<FeedTabKey>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Data states
  const [posts, setPosts] = useState<FeedPostItem[]>([]);
  const [lfgInvites, setLfgInvites] = useState<LfgGameInviteItem[]>([]);
  const [usersList, setUsersList] = useState<FeedUserResult[]>([]);
  const [loading, setLoading] = useState(true);

  // Composer states (Facebook-style quick post or LFG invite creator)
  const [composerMode, setComposerMode] = useState<'none' | 'post' | 'lfg'>('none');
  const [postContent, setPostContent] = useState('');
  const [postSport, setPostSport] = useState('Badminton');
  const [postImageUrl, setPostImageUrl] = useState('');
  const [isPublishingPost, setIsPublishingPost] = useState(false);

  // LFG Creator states
  const [lfgSport, setLfgSport] = useState('Badminton');
  const [lfgSkill, setLfgSkill] = useState('Intermediate');
  const [lfgVenueName, setLfgVenueName] = useState('');
  const [lfgDate, setLfgDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [lfgTime, setLfgTime] = useState('19:00 - 21:00');
  const [lfgSpotsTotal, setLfgSpotsTotal] = useState(4);
  const [lfgNotes, setLfgNotes] = useState('');
  const [isPublishingLfg, setIsPublishingLfg] = useState(false);

  // Inline comment inputs per post
  const [openCommentsPostIds, setOpenCommentsPostIds] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  // Touch swipe tracking for horizontal tab switching
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const isSearching = searchQuery.trim().length > 0;

  const currentAuthorName =
    profile?.display_name ||
    profile?.full_name ||
    user?.user_metadata?.display_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Motion Player';

  const currentAuthorAvatar =
    profile?.avatar_url || user?.user_metadata?.avatar_url || null;

  // Visible tabs: when not searching, show Facebook-style feed tabs (For You, Posts, LFG Squads);
  // when searching, include Players tab so users can switch across Posts, LFG, and Users.
  const visibleTabs = useMemo(() => {
    if (isSearching) return FEED_TABS;
    return FEED_TABS.filter((t) => t.key !== 'users');
  }, [isSearching]);

  useEffect(() => {
    if (!isSearching && activeTab === 'users') {
      setActiveTab('all');
    }
  }, [isSearching, activeTab]);

  const fetchFeedData = useCallback(async () => {
    setLoading(true);
    try {
      const [postsRes, lfgRes, profilesRes, coachesRes] = await Promise.all([
        supabase
          .from('feed_posts')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('player_invites')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('profiles')
          .select('id, display_name, full_name, avatar_url, bio, favorite_sport')
          .limit(100),
        supabase
          .from('coach_venue_affiliations')
          .select('coach_user_id')
          .is('venue_id', null)
          .eq('status', 'approved'),
      ]);

      if (!postsRes.error && postsRes.data) {
        setPosts(
          postsRes.data.map((p: any) => ({
            id: String(p.id),
            user_id: p.user_id || null,
            author_name: p.author_name || 'Motion Player',
            author_avatar: p.author_avatar || null,
            sport: p.sport || null,
            venue_name: p.venue_name || null,
            content: p.content || '',
            image_url: p.image_url || null,
            likes_count: Number(p.likes_count || 0),
            liked_by: Array.isArray(p.liked_by) ? p.liked_by : [],
            comments: Array.isArray(p.comments) ? p.comments : [],
            created_at: p.created_at || new Date().toISOString(),
          }))
        );
      }

      if (!lfgRes.error && lfgRes.data) {
        setLfgInvites(
          lfgRes.data.map((inv: any) => ({
            id: String(inv.id),
            host_id: inv.host_id || inv.user_id || null,
            host_name: inv.host_name || inv.creator_name || 'Squad Host',
            host_avatar: inv.host_avatar || null,
            title: inv.title || '',
            sport: inv.sport || 'Badminton',
            skill_level: inv.skill_level || inv.level || 'All Levels',
            venue_name: inv.venue_name || inv.location || 'TBD Venue',
            area: inv.area || '',
            date: inv.date || inv.match_date || '',
            time_slot: inv.time_slot || inv.time || '',
            spots_total: Number(inv.spots_total ?? inv.max_players ?? 4),
            spots_taken: Number(inv.spots_taken ?? inv.current_players ?? 1),
            joined_user_ids: Array.isArray(inv.joined_user_ids)
              ? inv.joined_user_ids
              : [],
            notes: inv.notes || inv.description || '',
            created_at: inv.created_at || new Date().toISOString(),
          }))
        );
      }

      const coachIds = new Set(
        (coachesRes.data || []).map((c: any) => String(c.coach_user_id))
      );

      if (!profilesRes.error && profilesRes.data) {
        setUsersList(
          profilesRes.data.map((prof: any) => ({
            id: String(prof.id),
            display_name:
              prof.display_name || prof.full_name || 'Motion Player',
            full_name: prof.full_name || prof.display_name || '',
            avatar_url: prof.avatar_url || '',
            bio: prof.bio || '',
            favorite_sport: prof.favorite_sport || '',
            is_certified_coach: coachIds.has(String(prof.id)),
          }))
        );
      }
    } catch (err) {
      console.error('MotionFeed fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFeedData();
  }, [fetchFeedData]);

  useEffect(() => {
    if (!prefillLobby) return;
    setActiveTab('all');
    setSearchQuery('');
    setComposerMode('lfg');
    if (prefillLobby.sport) setLfgSport(prefillLobby.sport);
    if (prefillLobby.venueName) setLfgVenueName(prefillLobby.venueName);
    if (prefillLobby.date) setLfgDate(prefillLobby.date);
    if (prefillLobby.timeSlot) setLfgTime(prefillLobby.timeSlot);
    if (prefillLobby.notes) setLfgNotes(prefillLobby.notes);
    onClearPrefill?.();
  }, [prefillLobby, onClearPrefill]);

  // Swipe handlers for switching tabs on touch devices
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;

    // Only trigger horizontal swipe when horizontal motion clearly exceeds vertical scroll
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.4) return;

    const currentIdx = visibleTabs.findIndex((t) => t.key === activeTab);
    if (currentIdx === -1) return;

    if (dx < 0 && currentIdx < visibleTabs.length - 1) {
      setActiveTab(visibleTabs[currentIdx + 1].key);
    } else if (dx > 0 && currentIdx > 0) {
      setActiveTab(visibleTabs[currentIdx - 1].key);
    }
  };

  // Filtered datasets when search bar has text
  const q = searchQuery.trim().toLowerCase();

  const filteredPosts = useMemo(() => {
    if (!q) return posts;
    return posts.filter((p) =>
      [p.author_name, p.content, p.sport, p.venue_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [posts, q]);

  const filteredLfg = useMemo(() => {
    if (!q) return lfgInvites;
    return lfgInvites.filter((inv) =>
      [
        inv.host_name,
        inv.title,
        inv.sport,
        inv.skill_level,
        inv.venue_name,
        inv.area,
        inv.notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [lfgInvites, q]);

  const filteredUsers = useMemo(() => {
    if (!q) return [];
    return usersList.filter((u) =>
      [u.display_name, u.full_name, u.bio, u.favorite_sport]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [usersList, q]);

  // Combined chronological stream (Facebook-style Posts + LFG Game Invitations)
  const combinedStream = useMemo(() => {
    const items: (
      | { kind: 'post'; created_at: string; data: FeedPostItem }
      | { kind: 'lfg'; created_at: string; data: LfgGameInviteItem }
    )[] = [
      ...filteredPosts.map((p) => ({
        kind: 'post' as const,
        created_at: p.created_at,
        data: p,
      })),
      ...filteredLfg.map((inv) => ({
        kind: 'lfg' as const,
        created_at: inv.created_at,
        data: inv,
      })),
    ];

    return items.sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [filteredPosts, filteredLfg]);

  // Actions
  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      onAuthModalOpen?.();
      return;
    }
    if (!postContent.trim()) return;

    setIsPublishingPost(true);

    const newPostPayload = {
      user_id: user.id,
      author_name: currentAuthorName,
      author_avatar: currentAuthorAvatar,
      sport: postSport,
      content: postContent.trim(),
      image_url: postImageUrl.trim() || null,
      likes_count: 0,
      liked_by: [],
      comments: [],
    };

    const { data, error } = await supabase
      .from('feed_posts')
      .insert([newPostPayload])
      .select()
      .single();

    setIsPublishingPost(false);

    if (error) {
      // Optimistic local fallback if feed_posts table isn't created yet
      setPosts((prev) => [
        {
          id: `local-${Date.now()}`,
          ...newPostPayload,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
    } else if (data) {
      setPosts((prev) => [data as FeedPostItem, ...prev]);
    }

    setPostContent('');
    setPostImageUrl('');
    setComposerMode('none');
  };

  const handleCreateLfg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      onAuthModalOpen?.();
      return;
    }

    setIsPublishingLfg(true);

    const newLfgPayload = {
      host_id: user.id,
      host_name: currentAuthorName,
      host_avatar: currentAuthorAvatar,
      sport: lfgSport,
      skill_level: lfgSkill,
      venue_name: lfgVenueName.trim() || venues[0]?.name || 'Local Court',
      date: lfgDate,
      time_slot: lfgTime,
      spots_total: Math.max(2, Number(lfgSpotsTotal)),
      spots_taken: 1,
      joined_user_ids: [user.id],
      notes: lfgNotes.trim(),
    };

    const { data, error } = await supabase
      .from('player_invites')
      .insert([newLfgPayload])
      .select()
      .single();

    setIsPublishingLfg(false);

    if (error) {
      setLfgInvites((prev) => [
        {
          id: `local-lfg-${Date.now()}`,
          ...newLfgPayload,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
    } else if (data) {
      setLfgInvites((prev) => [
        {
          ...newLfgPayload,
          id: String(data.id),
          created_at: data.created_at || new Date().toISOString(),
        },
        ...prev,
      ]);
    }

    setLfgNotes('');
    setComposerMode('none');
  };

  const handleToggleLike = async (post: FeedPostItem) => {
    if (!user?.id) {
      onAuthModalOpen?.();
      return;
    }

    const hasLiked = post.liked_by.includes(user.id);
    const nextLikedBy = hasLiked
      ? post.liked_by.filter((id) => id !== user.id)
      : [...post.liked_by, user.id];
    const nextCount = nextLikedBy.length;

    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? { ...p, liked_by: nextLikedBy, likes_count: nextCount }
          : p
      )
    );

    if (!post.id.startsWith('local-')) {
      await supabase
        .from('feed_posts')
        .update({ liked_by: nextLikedBy, likes_count: nextCount })
        .eq('id', post.id);
    }
  };

  const handleAddComment = async (post: FeedPostItem) => {
    if (!user?.id) {
      onAuthModalOpen?.();
      return;
    }
    const text = (commentDrafts[post.id] || '').trim();
    if (!text) return;

    const nextComments = [
      ...post.comments,
      {
        id: `${Date.now()}`,
        author_name: currentAuthorName,
        text,
        created_at: new Date().toISOString(),
      },
    ];

    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, comments: nextComments } : p))
    );
    setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));

    if (!post.id.startsWith('local-')) {
      await supabase
        .from('feed_posts')
        .update({ comments: nextComments })
        .eq('id', post.id);
    }
  };

  const handleJoinLfg = async (invite: LfgGameInviteItem) => {
    if (!user?.id) {
      onAuthModalOpen?.();
      return;
    }

    const alreadyJoined = invite.joined_user_ids.includes(user.id);
    const nextJoined = alreadyJoined
      ? invite.joined_user_ids.filter((id) => id !== user.id)
      : [...invite.joined_user_ids, user.id];
    const nextTaken = Math.max(1, nextJoined.length);

    setLfgInvites((prev) =>
      prev.map((inv) =>
        inv.id === invite.id
          ? { ...inv, joined_user_ids: nextJoined, spots_taken: nextTaken }
          : inv
      )
    );

    if (!invite.id.startsWith('local-')) {
      await supabase
        .from('player_invites')
        .update({ joined_user_ids: nextJoined, spots_taken: nextTaken })
        .eq('id', invite.id);
    }
  };

  const renderPostCard = (post: FeedPostItem) => {
    const isLiked = Boolean(user?.id && post.liked_by.includes(user.id));
    const showComments = Boolean(openCommentsPostIds[post.id]);

    return (
      <article
        key={`post-${post.id}`}
        className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-5 shadow-sm transition"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-black/10 dark:border-white/10 bg-[#9E9E9E]">
              {post.author_avatar ? (
                <img
                  src={post.author_avatar}
                  alt={post.author_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <DefaultAvatar />
              )}
            </div>
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => post.user_id && onOpenProfile?.(post.user_id)}
                className="truncate text-sm font-black text-[#101310] dark:text-[#F7F8F4] hover:underline text-left"
              >
                {post.author_name}
              </button>
              <p className="text-[11px] text-black/50 dark:text-[#F7F8F4]/55">
                {formatRelativeTime(post.created_at)}
                {post.venue_name ? ` · ${post.venue_name}` : ''}
              </p>
            </div>
          </div>

          {post.sport && (
            <span className="shrink-0 rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-3 py-1 text-[10px] font-black uppercase text-[#5d7112] dark:text-[#d8ff3e]">
              {post.sport}
            </span>
          )}
        </div>

        <p className="mt-3.5 whitespace-pre-line text-sm leading-relaxed text-[#101310] dark:text-[#F7F8F4]/90">
          {post.content}
        </p>

        {post.image_url && (
          <div className="mt-3.5 overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
            <img
              src={post.image_url}
              alt="Post attachment"
              className="max-h-96 w-full object-cover"
            />
          </div>
        )}

        <div className="mt-4 flex items-center gap-5 border-t border-black/10 dark:border-white/10 pt-3 text-xs font-bold text-black/60 dark:text-[#F7F8F4]/65">
          <button
            type="button"
            onClick={() => handleToggleLike(post)}
            className={`flex items-center gap-1.5 transition ${
              isLiked
                ? 'text-red-500 font-black'
                : 'hover:text-[#101310] dark:hover:text-white'
            }`}
          >
            <Heart size={15} className={isLiked ? 'fill-red-500' : ''} />
            <span>{post.likes_count}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setOpenCommentsPostIds((prev) => ({
                ...prev,
                [post.id]: !prev[post.id],
              }))
            }
            className="flex items-center gap-1.5 transition hover:text-[#101310] dark:hover:text-white"
          >
            <MessageCircle size={15} />
            <span>{post.comments.length} Comments</span>
          </button>
        </div>

        {showComments && (
          <div className="mt-3 space-y-2.5 border-t border-black/10 dark:border-white/10 pt-3">
            {post.comments.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2 text-xs"
              >
                <span className="font-black text-[#101310] dark:text-[#F7F8F4]">
                  {c.author_name}{' '}
                </span>
                <span className="text-black/75 dark:text-[#F7F8F4]/80">
                  {c.text}
                </span>
              </div>
            ))}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={commentDrafts[post.id] || ''}
                onChange={(e) =>
                  setCommentDrafts((prev) => ({
                    ...prev,
                    [post.id]: e.target.value,
                  }))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddComment(post);
                  }
                }}
                placeholder="Write a comment..."
                className="flex-1 rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-medium text-[#101310] dark:text-[#F7F8F4] outline-none"
              />
              <button
                type="button"
                onClick={() => handleAddComment(post)}
                className="rounded-xl bg-[#101310] dark:bg-[#d8ff3e] p-2 text-[#d8ff3e] dark:text-[#101310]"
              >
                <Send size={14} />
              </button>
            </div>
          </div>
        )}
      </article>
    );
  };

  const renderLfgCard = (inv: LfgGameInviteItem) => {
    const spotsLeft = Math.max(0, inv.spots_total - inv.spots_taken);
    const hasJoined = Boolean(user?.id && inv.joined_user_ids.includes(user.id));
    const isHost = Boolean(user?.id && inv.host_id === user.id);
    const matchedVenue = venues.find(
      (v) =>
        String(v.name || '').trim().toLowerCase() ===
        String(inv.venue_name || '').trim().toLowerCase()
    );

    return (
      <article
        key={`lfg-${inv.id}`}
        className="rounded-3xl border border-[#81971d]/35 dark:border-[#d8ff3e]/25 bg-white dark:bg-[#16171A] p-5 shadow-sm transition"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#d8ff3e] dark:text-[#101310]">
              <Users size={12} /> Looking for Group
            </span>
            <span className="rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-3 py-1 text-[10px] font-black text-[#5d7112] dark:text-[#d8ff3e]">
              {inv.sport} · {inv.skill_level}
            </span>
          </div>

          <span className="text-[11px] font-semibold text-black/45 dark:text-[#F7F8F4]/50">
            {formatRelativeTime(inv.created_at)}
          </span>
        </div>

        <div className="mt-3.5 flex items-center gap-3">
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-black/10 dark:border-white/10 bg-[#9E9E9E]">
            {inv.host_avatar ? (
              <img
                src={inv.host_avatar}
                alt={inv.host_name}
                className="h-full w-full object-cover"
              />
            ) : (
              <DefaultAvatar />
            )}
          </div>
          <div>
            <p className="text-sm font-black text-[#101310] dark:text-[#F7F8F4]">
              {inv.title || `${inv.sport} Session with ${inv.host_name}`}
            </p>
            <p className="text-[11px] text-black/55 dark:text-[#F7F8F4]/60">
              Hosted by{' '}
              <strong className="text-[#101310] dark:text-[#F7F8F4]">
                {inv.host_name}
              </strong>
            </p>
          </div>
        </div>

        {inv.notes && (
          <p className="mt-3 text-xs leading-relaxed text-black/75 dark:text-[#F7F8F4]/80">
            {inv.notes}
          </p>
        )}

        <div className="mt-4 grid grid-cols-1 gap-2 rounded-2xl bg-[#f7f8f4] dark:bg-[#0B0B0C] p-3 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] sm:grid-cols-3">
          {matchedVenue && onOpenVenue ? (
            <button
              type="button"
              onClick={() => onOpenVenue(matchedVenue)}
              className="flex items-center gap-2 truncate text-left hover:underline"
            >
              <MapPin size={14} className="shrink-0 text-[#81971d] dark:text-[#d8ff3e]" />
              <span className="truncate">{inv.venue_name}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 truncate">
              <MapPin size={14} className="shrink-0 text-[#81971d] dark:text-[#d8ff3e]" />
              <span className="truncate">{inv.venue_name}</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Calendar size={14} className="shrink-0 text-[#81971d] dark:text-[#d8ff3e]" />
            <span>{inv.date || 'Flexible Date'}</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock size={14} className="shrink-0 text-[#81971d] dark:text-[#d8ff3e]" />
            <span>{inv.time_slot || 'Evening'}</span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="text-xs font-extrabold">
            <span className="text-[#101310] dark:text-[#F7F8F4]">
              {inv.spots_taken}/{inv.spots_total} Players
            </span>{' '}
            <span
              className={
                spotsLeft > 0
                  ? 'text-[#6c8115] dark:text-[#d8ff3e]'
                  : 'text-red-500'
              }
            >
              ({spotsLeft > 0 ? `${spotsLeft} spots open` : 'Full'})
            </span>
          </div>

          {!isHost && (
            <button
              type="button"
              disabled={!hasJoined && spotsLeft === 0}
              onClick={() => handleJoinLfg(inv)}
              className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-black transition ${
                hasJoined
                  ? 'border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-[#101310] dark:text-[#F7F8F4]'
                  : 'bg-[#d8ff3e] text-[#101310] hover:bg-[#cbf528] disabled:opacity-40'
              }`}
            >
              {hasJoined ? (
                <>
                  <Check size={14} /> Joined Squad
                </>
              ) : (
                <>
                  <UserPlus size={14} /> Join Squad
                </>
              )}
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <section
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="mx-auto min-h-[85vh] max-w-2xl px-4 py-6 sm:px-6"
    >
      {/* TOP SEARCH BAR (exact placeholder: "Search") */}
      <div className="sticky top-16 z-20 -mx-4 bg-[#f7f8f4]/90 dark:bg-[#0B0B0C]/90 px-4 pb-3 pt-1 backdrop-blur-md sm:-mx-6 sm:px-6">
        <div className="relative flex items-center">
          <Search
            size={16}
            className="pointer-events-none absolute left-4 text-black/45 dark:text-[#F7F8F4]/50"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search"
            aria-label="Search"
            className="w-full rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] py-2.5 pl-11 pr-10 text-sm font-semibold text-[#101310] dark:text-[#F7F8F4] placeholder:text-black/45 dark:placeholder:text-[#F7F8F4]/45 shadow-xs outline-none transition focus:border-[#81971d] dark:focus:border-[#d8ff3e]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-3.5 rounded-full p-1 text-black/45 hover:text-black dark:text-[#F7F8F4]/50 dark:hover:text-white"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* CLICKABLE & SWIPEABLE SUB-TABS */}
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto border-b border-black/10 dark:border-white/10 pb-2 no-scrollbar">
          {visibleTabs.map((tab) => {
            const isActive = activeTab === tab.key;
            const count =
              tab.key === 'posts'
                ? filteredPosts.length
                : tab.key === 'lfg'
                ? filteredLfg.length
                : tab.key === 'users'
                ? filteredUsers.length
                : null;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-black transition ${
                  isActive
                    ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-xs'
                    : 'bg-white dark:bg-[#16171A] text-black/60 dark:text-[#F7F8F4]/70 border border-black/10 dark:border-white/10 hover:text-[#101310] dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                {isSearching && count !== null && (
                  <span className="opacity-75">({count})</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* FACEBOOK-STYLE QUICK COMPOSER BAR (shown when not actively searching) */}
      {!isSearching && (
        <div className="mt-3 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-black/10 dark:border-white/10 bg-[#9E9E9E]">
              {currentAuthorAvatar ? (
                <img
                  src={currentAuthorAvatar}
                  alt={currentAuthorName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <DefaultAvatar />
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                if (!user?.id) {
                  onAuthModalOpen?.();
                  return;
                }
                setComposerMode((prev) => (prev === 'post' ? 'none' : 'post'));
              }}
              className="flex-1 rounded-full bg-[#f7f8f4] dark:bg-[#0B0B0C] px-4 py-2.5 text-left text-xs font-semibold text-black/50 dark:text-[#F7F8F4]/55 hover:bg-black/5 dark:hover:bg-white/5"
            >
              Share a highlight, match recap, or court update...
            </button>
          </div>

          <div className="mt-3 flex items-center gap-2 border-t border-black/10 dark:border-white/10 pt-3">
            <button
              type="button"
              onClick={() => {
                if (!user?.id) {
                  onAuthModalOpen?.();
                  return;
                }
                setComposerMode((prev) => (prev === 'post' ? 'none' : 'post'));
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
                composerMode === 'post'
                  ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                  : 'bg-[#f7f8f4] dark:bg-[#0B0B0C] text-[#101310] dark:text-[#F7F8F4] hover:bg-[#eef7cf] dark:hover:bg-white/10'
              }`}
            >
              <Sparkles size={14} /> Create Post
            </button>

            <button
              type="button"
              onClick={() => {
                if (!user?.id) {
                  onAuthModalOpen?.();
                  return;
                }
                setComposerMode((prev) => (prev === 'lfg' ? 'none' : 'lfg'));
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
                composerMode === 'lfg'
                  ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                  : 'bg-[#f7f8f4] dark:bg-[#0B0B0C] text-[#101310] dark:text-[#F7F8F4] hover:bg-[#eef7cf] dark:hover:bg-white/10'
              }`}
            >
              <Plus size={14} /> Post LFG Squad Invite
            </button>
          </div>

          {/* CREATE POST FORM */}
          {composerMode === 'post' && (
            <form
              onSubmit={handleCreatePost}
              className="mt-3 space-y-3 border-t border-black/10 dark:border-white/10 pt-3"
            >
              <textarea
                rows={3}
                required
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder="What's happening on the court?"
                className="w-full rounded-2xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-3 text-xs font-medium text-[#101310] dark:text-[#F7F8F4] outline-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={postSport}
                  onChange={(e) => setPostSport(e.target.value)}
                  className="rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                >
                  {SPORTS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <div className="relative flex-1 min-w-[180px]">
                  <ImageIcon
                    size={13}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black/40 dark:text-white/40"
                  />
                  <input
                    type="url"
                    value={postImageUrl}
                    onChange={(e) => setPostImageUrl(e.target.value)}
                    placeholder="Photo URL (optional)"
                    className="w-full rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] py-2 pl-8 pr-3 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isPublishingPost || !postContent.trim()}
                  className="rounded-xl bg-[#d8ff3e] px-5 py-2 text-xs font-black text-[#101310] hover:bg-[#cbf528] disabled:opacity-40"
                >
                  {isPublishingPost ? 'Posting...' : 'Post'}
                </button>
              </div>
            </form>
          )}

          {/* CREATE LFG GAME INVITE FORM */}
          {composerMode === 'lfg' && (
            <form
              onSubmit={handleCreateLfg}
              className="mt-3 space-y-3 border-t border-black/10 dark:border-white/10 pt-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={lfgSport}
                  onChange={(e) => setLfgSport(e.target.value)}
                  className="rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                >
                  {SPORTS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  value={lfgSkill}
                  onChange={(e) => setLfgSkill(e.target.value)}
                  className="rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                >
                  <option value="All Levels">All Levels</option>
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Competitive">Competitive</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={lfgVenueName}
                  onChange={(e) => setLfgVenueName(e.target.value)}
                  placeholder="Venue / Court name"
                  className="rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 font-semibold text-[#101310] dark:text-[#F7F8F4] outline-none"
                />
                <input
                  type="date"
                  value={lfgDate}
                  onChange={(e) => setLfgDate(e.target.value)}
                  className="rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 font-semibold text-[#101310] dark:text-[#F7F8F4] outline-none"
                />
                <input
                  type="text"
                  value={lfgTime}
                  onChange={(e) => setLfgTime(e.target.value)}
                  placeholder="Time (e.g. 19:00 - 21:00)"
                  className="rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 font-semibold text-[#101310] dark:text-[#F7F8F4] outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <label className="flex items-center gap-1.5 font-bold text-[#101310] dark:text-[#F7F8F4]">
                  <span>Total Spots:</span>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    value={lfgSpotsTotal}
                    onChange={(e) => setLfgSpotsTotal(Number(e.target.value))}
                    className="w-16 rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-2.5 py-1.5 text-center font-black outline-none"
                  />
                </label>

                <input
                  type="text"
                  value={lfgNotes}
                  onChange={(e) => setLfgNotes(e.target.value)}
                  placeholder="Notes (e.g. Need 2 more for doubles, shuttlecocks included)"
                  className="flex-1 min-w-[200px] rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 font-medium text-[#101310] dark:text-[#F7F8F4] outline-none"
                />

                <button
                  type="submit"
                  disabled={isPublishingLfg}
                  className="rounded-xl bg-[#d8ff3e] px-5 py-2 font-black text-[#101310] hover:bg-[#cbf528] disabled:opacity-40"
                >
                  {isPublishingLfg ? 'Publishing...' : 'Post Invite'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* FEED CONTENT */}
      {loading ? (
        <div className="mt-10 flex flex-col items-center justify-center gap-2 text-xs font-bold text-black/50 dark:text-[#F7F8F4]/55">
          <Loader2 size={22} className="animate-spin text-[#81971d] dark:text-[#d8ff3e]" />
          <span>Loading Motion Feed...</span>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {/* WHEN SEARCHING & ON "ALL / FOR YOU" TAB: SHOW MATCHING USERS SECTION AT TOP */}
          {isSearching && activeTab === 'all' && filteredUsers.length > 0 && (
            <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/55">
                  Players &amp; Coaches ({filteredUsers.length})
                </p>
                {filteredUsers.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('users')}
                    className="text-xs font-black text-[#81971d] dark:text-[#d8ff3e] hover:underline"
                  >
                    See all
                  </button>
                )}
              </div>

              <div className="mt-3 divide-y divide-black/10 dark:divide-white/10">
                {filteredUsers.slice(0, 3).map((u) => (
                  <div
                    key={u.id}
                    onClick={() => onOpenProfile?.(u.id)}
                    className="flex items-center justify-between gap-3 py-2.5 cursor-pointer hover:opacity-80"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-black/10 dark:border-white/10 bg-[#9E9E9E]">
                        {u.avatar_url ? (
                          <img
                            src={u.avatar_url}
                            alt={u.display_name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <DefaultAvatar />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                          {u.display_name}
                        </p>
                        <p className="truncate text-[11px] text-black/50 dark:text-[#F7F8F4]/55">
                          {u.bio || u.favorite_sport || 'Motion Member'}
                        </p>
                      </div>
                    </div>

                    {u.is_certified_coach && (
                      <span className="shrink-0 rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-2.5 py-0.5 text-[10px] font-black text-[#5d7112] dark:text-[#d8ff3e]">
                        Coach
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: FOR YOU (MIXED FACEBOOK-STYLE FEED OF POSTS & LFG INVITES) */}
          {activeTab === 'all' &&
            (combinedStream.length > 0 ? (
              combinedStream.map((item) =>
                item.kind === 'post'
                  ? renderPostCard(item.data)
                  : renderLfgCard(item.data)
              )
            ) : !isSearching || filteredUsers.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] p-10 text-center text-xs font-bold text-black/50 dark:text-[#F7F8F4]/55">
                {isSearching
                  ? `No posts, LFG invites, or users matched "${searchQuery}".`
                  : 'No posts or game invitations yet. Be the first to post above!'}
              </div>
            ) : null)}

          {/* TAB: POSTS ONLY */}
          {activeTab === 'posts' &&
            (filteredPosts.length > 0 ? (
              filteredPosts.map((p) => renderPostCard(p))
            ) : (
              <div className="rounded-3xl border border-dashed border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] p-10 text-center text-xs font-bold text-black/50 dark:text-[#F7F8F4]/55">
                No posts found.
              </div>
            ))}

          {/* TAB: LFG SQUADS ONLY */}
          {activeTab === 'lfg' &&
            (filteredLfg.length > 0 ? (
              filteredLfg.map((inv) => renderLfgCard(inv))
            ) : (
              <div className="rounded-3xl border border-dashed border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] p-10 text-center text-xs font-bold text-black/50 dark:text-[#F7F8F4]/55">
                No LFG squad invitations found.
              </div>
            ))}

          {/* TAB: USERS (SEARCH RESULTS) */}
          {activeTab === 'users' &&
            (filteredUsers.length > 0 ? (
              <div className="divide-y divide-black/10 dark:divide-white/10 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-2 shadow-sm">
                {filteredUsers.map((u) => (
                  <div
                    key={u.id}
                    onClick={() => onOpenProfile?.(u.id)}
                    className="flex items-center justify-between gap-3 rounded-2xl p-3 cursor-pointer transition hover:bg-[#f7f8f4] dark:hover:bg-white/5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-black/10 dark:border-white/10 bg-[#9E9E9E]">
                        {u.avatar_url ? (
                          <img
                            src={u.avatar_url}
                            alt={u.display_name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <DefaultAvatar />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-black text-[#101310] dark:text-[#F7F8F4]">
                          {u.display_name}
                        </p>
                        <p className="truncate text-xs text-black/55 dark:text-[#F7F8F4]/60">
                          {u.bio || u.favorite_sport || 'Motion Player'}
                        </p>
                      </div>
                    </div>

                    {u.is_certified_coach && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-3 py-1 text-[10px] font-black text-[#5d7112] dark:text-[#d8ff3e]">
                        <Trophy size={11} /> Certified Coach
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-3xl border border-dashed border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] p-10 text-center text-xs font-bold text-black/50 dark:text-[#F7F8F4]/55">
                No players matched &ldquo;{searchQuery}&rdquo;.
              </div>
            ))}
        </div>
      )}
    </section>
  );
}