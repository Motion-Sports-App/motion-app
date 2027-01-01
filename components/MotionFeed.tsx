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
  Flame,
  Compass,
  LayoutGrid,
  Radio,
  ArrowUpRight,
  Lock,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import DefaultAvatar from '@/components/DefaultAvatar';
import { useLanguage, type Translate } from '@/components/LanguageProvider';
import MotionSelect from '@/components/MotionSelect';
import PostPhoto from '@/components/PostPhoto';
import { moderationService, type BlockState } from '@/lib/services/moderationService';
import { FEED_POST_COLUMNS, socialService } from '@/lib/services/socialService';
import { rankPosts } from '@/lib/feedRanking';
import { shrinkPhoto } from '@/lib/shrinkPhoto';
import { bangkokNow } from '@/lib/slots';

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
  /** The photo is inside the post and still has to be loaded; see PostPhoto. */
  has_inline_photo?: boolean;
  likes_count: number;
  liked_by: string[];
  comments: {
    id: string;
    author_name: string;
    text: string;
    created_at: string;
  }[];
  created_at: string;
  isFeatured?: boolean;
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

const toUserResult = (prof: any): FeedUserResult => ({
  id: String(prof.id),
  display_name: prof.display_name || prof.full_name || 'Motion Player',
  full_name: prof.full_name || prof.display_name || '',
  avatar_url: prof.avatar_url || '',
  bio: prof.bio || '',
  favorite_sport: (Array.isArray(prof.sports) && prof.sports[0]?.sport) || '',
});

type FeedTabKey = 'all' | 'posts' | 'lfg' | 'users';
type CreateModalStep = 'closed' | 'choose' | 'post' | 'lfg';

const FEED_TABS: { key: FeedTabKey; label: string; icon: React.ReactNode }[] = [
  { key: 'all', label: 'Explore', icon: <Compass size={14} /> },
  { key: 'posts', label: 'Posts', icon: <LayoutGrid size={14} /> },
  { key: 'lfg', label: 'LFG Squads', icon: <Users size={14} /> },
  { key: 'users', label: 'Players', icon: <Trophy size={14} /> },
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

const SPORT_GRADIENTS: Record<string, string> = {
  Badminton: 'from-[#182208] via-[#27380c] to-[#101310]',
  Tennis: 'from-[#1f2912] via-[#364718] to-[#111411]',
  Padel: 'from-[#0d2229] via-[#153944] to-[#101310]',
  Pickleball: 'from-[#28210a] via-[#463a10] to-[#101310]',
  Basketball: 'from-[#2b140c] via-[#4a2113] to-[#101310]',
  Futsal: 'from-[#0e2618] via-[#174229] to-[#101310]',
  Squash: 'from-[#1f132b] via-[#341f4a] to-[#101310]',
};

// Stand-in starter cards shown only until the community reaches 6+ real posts
const STARTER_EXPLORE_POSTS: FeedPostItem[] = [
  {
    id: 'starter-1',
    user_id: null,
    author_name: 'Motion Bangkok',
    sport: 'Badminton',
    venue_name: 'Sukhumvit Smash Arena',
    content: 'Friday night 4v4 king-of-the-court rally sessions are heating up. Drop your court check-in below!',
    image_url:
      'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=900&q=80',
    likes_count: 42,
    liked_by: [],
    comments: [
      {
        id: 'sc-1',
        author_name: 'Ken T.',
        text: 'Court 3 was electric tonight 🔥',
        created_at: new Date(Date.now() - 3600000).toISOString(),
      },
    ],
    created_at: new Date(Date.now() - 7200000).toISOString(),
    isFeatured: true,
  },
  {
    id: 'starter-2',
    user_id: null,
    author_name: 'Coach Niran',
    sport: 'Padel',
    venue_name: 'Thong Lo Padel Club',
    content: 'Quick tip: split-step right as your opponent makes contact on the bandeja—adds half a second to every defensive lob.',
    image_url:
      'https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=900&q=80',
    likes_count: 68,
    liked_by: [],
    comments: [],
    created_at: new Date(Date.now() - 14400000).toISOString(),
    isFeatured: true,
  },
  {
    id: 'starter-3',
    user_id: null,
    author_name: 'Salaya Night Hoops',
    sport: 'Basketball',
    venue_name: 'Salaya Indoor Hardwood',
    content: 'Full-court runs every Tuesday & Thursday at 20:00. Looking for two more guards for next week!',
    image_url:
      'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=900&q=80',
    likes_count: 31,
    liked_by: [],
    comments: [],
    created_at: new Date(Date.now() - 21600000).toISOString(),
    isFeatured: true,
  },
  {
    id: 'starter-4',
    user_id: null,
    author_name: 'Ploy R.',
    sport: 'Tennis',
    venue_name: 'Phaya Thai Clay & Hard',
    content: 'Golden hour serves before the evening rain rolled in. Nothing beats 18:00 court lighting.',
    image_url:
      'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=900&q=80',
    likes_count: 54,
    liked_by: [],
    comments: [],
    created_at: new Date(Date.now() - 28800000).toISOString(),
    isFeatured: true,
  },
  {
    id: 'starter-5',
    user_id: null,
    author_name: 'Bangkok Pickleball Crew',
    sport: 'Pickleball',
    venue_name: 'Rama 9 Social Courts',
    content: 'Open dink & third-shot drop mixer this Sunday morning. All skill levels welcome!',
    image_url:
      'https://images.unsplash.com/photo-1617083934555-ac7d4fee8909?auto=format&fit=crop&w=900&q=80',
    likes_count: 29,
    liked_by: [],
    comments: [],
    created_at: new Date(Date.now() - 36000000).toISOString(),
    isFeatured: true,
  },
  {
    id: 'starter-6',
    user_id: null,
    author_name: 'Chatuchak Futsal League',
    sport: 'Futsal',
    venue_name: 'Chatuchak Arena Pitch 2',
    content: 'Matchday 6 highlights—last-minute nutmeg winner in extra time.',
    image_url:
      'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=900&q=80',
    likes_count: 83,
    liked_by: [],
    comments: [],
    created_at: new Date(Date.now() - 43200000).toISOString(),
    isFeatured: true,
  },
];

const hasPhoto = (post: FeedPostItem) => Boolean(post.image_url || post.has_inline_photo);

const formatRelativeTime = (
  t: Translate,
  tDate: (date: string) => string,
  isoDate?: string
) => {
  if (!isoDate) return t('Just now');
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return t('Just now');
  if (mins < 60) return t('{n}m', { n: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t('{n}h', { n: hrs });
  const days = Math.floor(hrs / 24);
  if (days < 7) return t('{n}d', { n: days });
  return tDate(new Date(isoDate).toLocaleDateString('en-CA'));
};

export default function MotionFeed({
  user,
  profile,
  authLoading = false,
  venues = [],
  searchQuery,
  onSearchQueryChange: setSearchQuery,
  prefillLobby,
  onClearPrefill,
  onBack,
  onAuthModalOpen,
  onOpenVenue,
  onOpenProfile,
}: {
  user?: any;
  profile?: any;
  authLoading?: boolean;
  venues?: any[];
  /** Held by the page so the search survives opening a profile and coming back. */
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  prefillLobby?: LobbyDraftPrefill | null;
  onClearPrefill?: () => void;
  onBack?: () => void;
  onAuthModalOpen?: () => void;
  onOpenVenue?: (venue: any) => void;
  onOpenProfile?: (userId?: string) => void;
}) {
  const { t, tData, tDate, tError } = useLanguage();
  const [activeTab, setActiveTab] = useState<FeedTabKey>('all');
  const [selectedSportFilter, setSelectedSportFilter] = useState<string>('All');

  // Internal session + fresh profile sync so refresh never flashes logged-out or stale avatar
  const [resolvedUser, setResolvedUser] = useState<any>(user ?? null);
  const [freshProfile, setFreshProfile] = useState<any>(profile ?? null);
  const [checkingSession, setCheckingSession] = useState<boolean>(
    !user?.id && authLoading !== false
  );

  // Data states: real user posts vs. stand-in posts (stand-ins auto-retire as realPosts grow)
  const [realPosts, setRealPosts] = useState<FeedPostItem[]>([]);
  const [starterPosts, setStarterPosts] = useState<FeedPostItem[]>(STARTER_EXPLORE_POSTS);
  const [lfgInvites, setLfgInvites] = useState<LfgGameInviteItem[]>([]);
  // Players this user follows; null until loaded
  const [following, setFollowing] = useState<FeedUserResult[] | null>(null);
  const [coachIds, setCoachIds] = useState<Set<string>>(new Set());
  const [blocks, setBlocks] = useState<Map<string, BlockState>>(new Map());
  const [userMatches, setUserMatches] = useState<FeedUserResult[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [loading, setLoading] = useState(true);

  // Lightbox modal for clicking an Instagram Explore tile
  const [selectedModalPost, setSelectedModalPost] = useState<FeedPostItem | null>(null);
  const [doubleTapHeartId, setDoubleTapHeartId] = useState<string | null>(null);

  // Create Modal / Mobile Bottom-Sheet state
  const [createStep, setCreateStep] = useState<CreateModalStep>('closed');
  const [postContent, setPostContent] = useState('');
  const [postSport, setPostSport] = useState(''); // empty = no sport tag
  const [postVenueTag, setPostVenueTag] = useState('');
  const [postImageUrl, setPostImageUrl] = useState('');
  const [photoError, setPhotoError] = useState(false);
  const [isPublishingPost, setIsPublishingPost] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // LFG Creator states
  const [lfgSport, setLfgSport] = useState('Badminton');
  const [lfgSkill, setLfgSkill] = useState('Intermediate');
  const [lfgVenueName, setLfgVenueName] = useState('');
  const [lfgDate, setLfgDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [lfgTime, setLfgTime] = useState('19:00 - 21:00');
  const [lfgSpotsTotal, setLfgSpotsTotal] = useState(4);
  const [lfgNotes, setLfgNotes] = useState('');
  const [lfgError, setLfgError] = useState<unknown>(null);
  const [joinError, setJoinError] = useState<{ id: string; error: unknown } | null>(null);
  const [isPublishingLfg, setIsPublishingLfg] = useState(false);

  // Inline comment inputs per post
  const [openCommentsPostIds, setOpenCommentsPostIds] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  // Touch swipe tracking for horizontal tab switching & mobile sheet swipe-down dismiss
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const sheetStartY = useRef<number | null>(null);
  const [sheetDragY, setSheetDragY] = useState(0);

  // Sync props when parent updates
  useEffect(() => {
    if (user !== undefined) setResolvedUser(user);
  }, [user]);

  useEffect(() => {
    if (profile !== undefined && profile !== null) setFreshProfile(profile);
  }, [profile]);

  // Verify Supabase session & always pull the latest profiles row so avatar_url is never stale
  useEffect(() => {
    let isMounted = true;

    const loadCurrentProfile = async (uid: string) => {
      const { data } = await supabase
        .from('profiles')
        .select('id, display_name, full_name, avatar_url, bio, sports')
        .eq('id', uid)
        .single();
      if (isMounted && data) {
        setFreshProfile(data);
      }
    };

    if (user?.id) {
      setCheckingSession(false);
      loadCurrentProfile(user.id);
    } else {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (!isMounted) return;
        const sessionUser = session?.user ?? null;
        setResolvedUser(sessionUser);
        setCheckingSession(false);
        if (sessionUser?.id) {
          loadCurrentProfile(sessionUser.id);
        }
      });
    }

    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  const activeUser = resolvedUser;
  const activeProfile = freshProfile || profile;
  const isAuthenticated = Boolean(activeUser?.id);
  const isSearching = searchQuery.trim().length > 0;

  // Progressively displace stand-in posts as real users publish, removing all stand-ins once >= 6 real posts exist
  const posts = useMemo(() => {
    const targetMinCards = STARTER_EXPLORE_POSTS.length;
    if (realPosts.length >= targetMinCards) {
      return realPosts;
    }
    const remainingFillCount = targetMinCards - realPosts.length;
    return [...realPosts, ...starterPosts.slice(0, remainingFillCount)];
  }, [realPosts, starterPosts]);

  const currentAuthorName =
    activeProfile?.display_name ||
    activeProfile?.full_name ||
    activeUser?.user_metadata?.display_name ||
    activeUser?.user_metadata?.full_name ||
    activeUser?.email?.split('@')[0] ||
    'Motion Player';

  // Always prioritize the live `profiles.avatar_url` row over stale `user_metadata.avatar_url`
  const currentAuthorAvatar =
    activeProfile?.avatar_url || activeUser?.user_metadata?.avatar_url || null;

  const visibleTabs = useMemo(() => {
    if (isSearching) return FEED_TABS;
    return FEED_TABS.filter((t) => t.key !== 'users');
  }, [isSearching]);

  useEffect(() => {
    if (!isSearching && activeTab === 'users') {
      setActiveTab('all');
    }
  }, [isSearching, activeTab]);

  // Lock body scroll when the Create modal/sheet is open
  useEffect(() => {
    if (createStep === 'closed') {
      setSheetDragY(0);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [createStep]);

  const fetchFeedData = useCallback(async () => {
    if (!activeUser?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [postsRes, lfgRes, meRes, coachesRes, blockMap, followed, photos] = await Promise.all([
        supabase
          .from('feed_posts')
          .select(FEED_POST_COLUMNS)
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('player_invites')
          .select('*')
          .or(`date.is.null,date.gte.${bangkokNow().date}`) // not ones already played
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('profiles')
          .select('id, display_name, full_name, avatar_url, bio, sports')
          .eq('id', activeUser.id)
          .maybeSingle(),
        supabase
          .from('coach_venue_affiliations')
          .select('coach_user_id')
          .is('venue_id', null)
          .eq('status', 'approved'),
        moderationService.getBlocks().catch((err) => {
          // Better to show the feed unfiltered than not at all
          console.error('Block list error:', err);
          return new Map<string, BlockState>();
        }),
        socialService.getFollowing(activeUser.id).catch((err) => {
          console.error('Following list error:', err);
          return null;
        }),
        socialService.getPostPhotos(50).catch((err) => {
          console.error('Post photos error:', err);
          return null;
        }),
      ]);
      setBlocks(blockMap);
      setFollowing(followed?.map(toUserResult) ?? null);

      const dbPosts: FeedPostItem[] =
        !postsRes.error && postsRes.data
          ? postsRes.data.map((p: any) => ({
              id: String(p.id),
              user_id: p.user_id || null,
              author_name: p.author_name || 'Motion Player',
              author_avatar: p.author_avatar || null,
              sport: p.sport || null,
              venue_name: p.venue_name || null,
              content: p.content || '',
              image_url: photos?.urls.get(String(p.id)) ?? null,
              has_inline_photo: photos?.inlineIds.has(String(p.id)) ?? false,
              likes_count: Number(p.likes_count || 0),
              liked_by: Array.isArray(p.liked_by) ? p.liked_by : [],
              comments: Array.isArray(p.comments) ? p.comments : [],
              created_at: p.created_at || new Date().toISOString(),
            }))
          : [];

      // Ranked once per load, so posts don't jump around while liking them
      const mySports = meRes.data?.sports;
      setRealPosts(
        rankPosts(dbPosts, {
          id: activeUser.id,
          followingIds: new Set((followed ?? []).map((p) => p.id)),
          sports: Array.isArray(mySports) ? mySports.map((s: any) => s.sport) : [],
        })
      );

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

      setCoachIds(
        new Set((coachesRes.data || []).map((c: any) => String(c.coach_user_id)))
      );

      // Keep current user's profile avatar synced with the latest row
      if (meRes.data) {
        setFreshProfile((prev: any) => ({ ...prev, ...meRes.data }));
      }
    } catch (err) {
      console.error('MotionFeed fetch error:', err);
      setRealPosts([]);
    } finally {
      setLoading(false);
    }
  }, [activeUser?.id]);

  useEffect(() => {
    fetchFeedData();
  }, [fetchFeedData]);

  useEffect(() => {
    if (!prefillLobby || !activeUser?.id) return;
    setActiveTab('lfg');
    setSearchQuery('');
    setCreateStep('lfg');
    if (prefillLobby.sport) setLfgSport(prefillLobby.sport);
    if (prefillLobby.venueName) setLfgVenueName(prefillLobby.venueName);
    if (prefillLobby.date) setLfgDate(prefillLobby.date);
    if (prefillLobby.timeSlot) setLfgTime(prefillLobby.timeSlot);
    if (prefillLobby.notes) setLfgNotes(prefillLobby.notes);
    onClearPrefill?.();
  }, [prefillLobby, onClearPrefill, activeUser?.id, setSearchQuery]);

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

    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.4) return;

    const currentIdx = visibleTabs.findIndex((t) => t.key === activeTab);
    if (currentIdx === -1) return;

    if (dx < 0 && currentIdx < visibleTabs.length - 1) {
      setActiveTab(visibleTabs[currentIdx + 1].key);
    } else if (dx > 0 && currentIdx > 0) {
      setActiveTab(visibleTabs[currentIdx - 1].key);
    }
  };

  // Filtered datasets
  const q = searchQuery.trim().toLowerCase();

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (p.user_id && blocks.has(p.user_id)) return false;
      const sportOk =
        selectedSportFilter === 'All' ||
        String(p.sport || '').toLowerCase() === selectedSportFilter.toLowerCase();
      if (!sportOk) return false;
      if (!q) return true;
      return [p.author_name, p.content, p.sport, p.venue_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [posts, q, selectedSportFilter, blocks]);

  const visibleLfg = useMemo(
    () => lfgInvites.filter((inv) => !inv.host_id || !blocks.has(inv.host_id)),
    [lfgInvites, blocks]
  );

  const filteredLfg = useMemo(() => {
    return visibleLfg.filter((inv) => {
      const sportOk =
        selectedSportFilter === 'All' ||
        String(inv.sport || '').toLowerCase() === selectedSportFilter.toLowerCase();
      if (!sportOk) return false;
      if (!q) return true;
      return [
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
        .includes(q);
    });
  }, [visibleLfg, q, selectedSportFilter]);

  // Look players up in the database once typing pauses
  useEffect(() => {
    if (!q || !activeUser?.id) {
      setUserMatches([]);
      setSearchingUsers(false);
      return;
    }
    let cancelled = false;
    setSearchingUsers(true);
    const timer = setTimeout(async () => {
      try {
        const players = await socialService.searchPlayers(q);
        if (!cancelled) setUserMatches(players.map(toUserResult));
      } catch (err) {
        console.error('Player search error:', err);
        if (!cancelled) setUserMatches([]);
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, activeUser?.id]);

  const withCoachBadge = (u: FeedUserResult): FeedUserResult => ({
    ...u,
    is_certified_coach: coachIds.has(u.id),
  });
  const followedPlayers = (following ?? []).filter((u) => !blocks.has(u.id)).map(withCoachBadge);
  const followedIds = new Set(followedPlayers.map((u) => u.id));
  const filteredUsers = userMatches.filter((u) => !blocks.has(u.id)).map(withCoachBadge);

  // Handle local device image upload -> small Data URL preview
  const handleLocalImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = ''; // so the same photo can be picked again
    setPhotoError(false);
    try {
      setPostImageUrl(await shrinkPhoto(file));
    } catch (err) {
      console.error('Photo error:', err);
      setPhotoError(true);
    }
  };

  // Actions
  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUser?.id) {
      onAuthModalOpen?.();
      return;
    }
    if (!postContent.trim()) return;

    setIsPublishingPost(true);
    const imageUrl = postImageUrl
      ? await socialService.uploadPostPhoto(activeUser.id, postImageUrl)
      : null;

    const newPostPayload = {
      user_id: activeUser.id,
      author_name: currentAuthorName,
      author_avatar: currentAuthorAvatar,
      sport: postSport || null,
      venue_name: postVenueTag.trim() || null,
      content: postContent.trim(),
      image_url: imageUrl,
      likes_count: 0,
      liked_by: [],
      comments: [],
    };

    const { data, error } = await supabase
      .from('feed_posts')
      .insert([newPostPayload])
      .select('id, created_at')
      .single();

    setIsPublishingPost(false);

    if (error) {
      setRealPosts((prev) => [
        {
          id: `local-${Date.now()}`,
          ...newPostPayload,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
    } else if (data) {
      setRealPosts((prev) => [
        { ...newPostPayload, id: String(data.id), created_at: data.created_at },
        ...prev,
      ]);
    }

    setPostContent('');
    setPostSport('');
    setPostImageUrl('');
    setPostVenueTag('');
    setCreateStep('closed');
  };

  const handleCreateLfg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUser?.id) {
      onAuthModalOpen?.();
      return;
    }

    setIsPublishingLfg(true);
    setLfgError(null);

    const newLfgPayload = {
      host_id: activeUser.id,
      host_name: currentAuthorName,
      host_avatar: currentAuthorAvatar,
      sport: lfgSport,
      skill_level: lfgSkill,
      venue_name: lfgVenueName.trim() || venues[0]?.name || 'Local Court',
      date: lfgDate || null,
      time_slot: lfgTime,
      spots_total: Math.max(2, Number(lfgSpotsTotal)),
      notes: lfgNotes.trim(),
    };

    const { data, error } = await supabase
      .from('player_invites')
      .insert([newLfgPayload])
      .select('id, created_at')
      .single();

    setIsPublishingLfg(false);

    if (error) {
      setLfgError(error); // the form stays open so nothing typed is lost
      return;
    }
    setLfgInvites((prev) => [
      {
        ...newLfgPayload,
        id: String(data.id),
        date: newLfgPayload.date || '',
        spots_taken: 1,
        joined_user_ids: [activeUser.id],
        created_at: data.created_at,
      },
      ...prev,
    ]);

    setLfgNotes('');
    setCreateStep('closed');
  };

  const handleToggleLike = async (post: FeedPostItem, forceLike = false) => {
    if (!activeUser?.id) {
      onAuthModalOpen?.();
      return;
    }

    const hasLiked = post.liked_by.includes(activeUser.id);
    if (forceLike && hasLiked) {
      setDoubleTapHeartId(post.id);
      setTimeout(() => setDoubleTapHeartId(null), 650);
      return;
    }

    const nextLikedBy = hasLiked
      ? post.liked_by.filter((id) => id !== activeUser.id)
      : [...post.liked_by, activeUser.id];
    const delta = hasLiked ? -1 : 1;
    const nextCount = Math.max(0, post.likes_count + delta);

    if (!hasLiked) {
      setDoubleTapHeartId(post.id);
      setTimeout(() => setDoubleTapHeartId(null), 650);
    }

    const applyUpdate = (list: FeedPostItem[]) =>
      list.map((p) =>
        p.id === post.id
          ? { ...p, liked_by: nextLikedBy, likes_count: nextCount }
          : p
      );

    if (post.id.startsWith('starter-')) {
      setStarterPosts(applyUpdate);
    } else {
      setRealPosts(applyUpdate);
    }

    if (selectedModalPost?.id === post.id) {
      setSelectedModalPost((prev) =>
        prev ? { ...prev, liked_by: nextLikedBy, likes_count: nextCount } : null
      );
    }

    if (!post.id.startsWith('local-') && !post.id.startsWith('starter-')) {
      await supabase
        .from('feed_posts')
        .update({ liked_by: nextLikedBy, likes_count: nextCount })
        .eq('id', post.id);
    }
  };

  const handleAddComment = async (post: FeedPostItem) => {
    if (!activeUser?.id) {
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

    const applyUpdate = (list: FeedPostItem[]) =>
      list.map((p) => (p.id === post.id ? { ...p, comments: nextComments } : p));

    if (post.id.startsWith('starter-')) {
      setStarterPosts(applyUpdate);
    } else {
      setRealPosts(applyUpdate);
    }

    if (selectedModalPost?.id === post.id) {
      setSelectedModalPost((prev) =>
        prev ? { ...prev, comments: nextComments } : null
      );
    }
    setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));

    if (!post.id.startsWith('local-') && !post.id.startsWith('starter-')) {
      await supabase
        .from('feed_posts')
        .update({ comments: nextComments })
        .eq('id', post.id);
    }
  };

  const handleJoinLfg = async (invite: LfgGameInviteItem) => {
    if (!activeUser?.id) {
      onAuthModalOpen?.();
      return;
    }

    const alreadyJoined = invite.joined_user_ids.includes(activeUser.id);
    const setMembers = (ids: string[]) =>
      setLfgInvites((prev) =>
        prev.map((inv) =>
          inv.id === invite.id
            ? { ...inv, joined_user_ids: ids, spots_taken: Math.max(1, ids.length) }
            : inv
        )
      );

    setJoinError(null);
    setMembers(
      alreadyJoined
        ? invite.joined_user_ids.filter((id) => id !== activeUser.id)
        : [...invite.joined_user_ids, activeUser.id]
    );
    const { data, error } = await supabase.rpc('set_squad_membership', {
      p_squad_id: invite.id,
      p_join: !alreadyJoined,
    });
    if (error) {
      setMembers(invite.joined_user_ids);
      setJoinError({ id: invite.id, error });
    } else {
      setMembers(data as string[]);
    }
  };

  // PREVENT HYDRATION FLASH: Wait until auth session check completes before deciding between Gate and Feed
  if (checkingSession || authLoading) {
    return (
      <section className="mx-auto flex min-h-[78vh] max-w-6xl items-center justify-center px-4 py-12">
        <Loader2
          size={26}
          className="animate-spin text-[#81971d] dark:text-[#d8ff3e]"
        />
      </section>
    );
  }

  // LOGIN GATE: Require authentication before viewing or interacting with Motion Feed
  if (!isAuthenticated) {
    return (
      <section className="mx-auto flex min-h-[78vh] max-w-2xl flex-col items-center justify-center px-4 py-12 text-center sm:px-6">
        <div className="w-full rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-8 shadow-sm sm:p-12">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]">
            <Lock size={24} />
          </div>

          <p className="mt-5 text-[11px] font-black uppercase tracking-[.2em] text-[#81971d] dark:text-[#d8ff3e]">
            {t('MEMBERS ONLY COMMUNITY')}
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4] sm:text-4xl">
            {t('Sign in to enter Motion Feed')}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-black/60 dark:text-[#F7F8F4]/65">
            {t('Connect with local players, share match highlights, and join open LFG court squads across Bangkok.')}
          </p>

          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => onAuthModalOpen?.()}
              className="w-full rounded-full bg-[#d8ff3e] px-7 py-3.5 text-sm font-black text-[#101310] transition hover:bg-[#cbf528] sm:w-auto"
            >
              {t('Sign in / Create account')}
            </button>

            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="w-full rounded-full border border-black/15 dark:border-white/15 bg-transparent px-6 py-3.5 text-sm font-bold text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/5 sm:w-auto"
              >
                {t('Back to courts')}
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  // INSTAGRAM EXPLORE TILE (4:5 Visual Card)
  const renderExploreTile = (post: FeedPostItem, idx: number) => {
    const gradient =
      SPORT_GRADIENTS[post.sport || 'Badminton'] || SPORT_GRADIENTS.Badminton;
    const isLiked = Boolean(activeUser?.id && post.liked_by.includes(activeUser.id));
    const displayAvatar =
      post.user_id && post.user_id === activeUser?.id && currentAuthorAvatar
        ? currentAuthorAvatar
        : post.author_avatar;

    return (
      <div
        key={`tile-${post.id}`}
        onClick={() => setSelectedModalPost(post)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          handleToggleLike(post, true);
        }}
        className={`group relative aspect-[4/5] cursor-pointer overflow-hidden rounded-2xl border border-black/10 dark:border-white/10 bg-gradient-to-br ${gradient} shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-xl ${
          idx === 0 ? 'sm:col-span-2 sm:row-span-2 sm:aspect-auto' : ''
        }`}
      >
        {hasPhoto(post) ? (
          <PostPhoto
            post={post}
            alt={post.content}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col justify-between p-5 text-white">
            {post.sport ? (
              <span className="self-start rounded-full bg-[#d8ff3e] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#101310]">
                {tData(post.sport)}
              </span>
            ) : (
              <div className="h-4" />
            )}
            <p className="line-clamp-5 text-base font-black leading-snug tracking-tight sm:text-lg">
              &ldquo;{post.content}&rdquo;
            </p>
            <div className="h-4" />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/25 opacity-95 transition group-hover:opacity-100" />

        {doubleTapHeartId === post.id && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <Heart
              size={64}
              className="animate-ping fill-[#d8ff3e] text-[#d8ff3e]"
            />
          </div>
        )}

        <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
          {post.sport && (
            <span className="rounded-full bg-black/60 backdrop-blur-md border border-white/15 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-[#d8ff3e]">
              {tData(post.sport)}
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleLike(post);
            }}
            className="ml-auto flex items-center gap-1 rounded-full bg-black/55 backdrop-blur-md px-2.5 py-1 text-[11px] font-black text-white transition hover:bg-black/80"
          >
            <Heart
              size={13}
              className={isLiked ? 'fill-red-500 text-red-500' : 'text-white'}
            />
            <span>{post.likes_count}</span>
          </button>
        </div>

        <div className="absolute bottom-3 left-3 right-3 text-white">
          <p className="line-clamp-2 text-xs font-bold leading-snug text-white/95 sm:text-sm">
            {post.content}
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-white/75">
            <div className="flex items-center gap-1.5 truncate">
              <div className="h-5 w-5 shrink-0 overflow-hidden rounded-full border border-white/30 bg-[#9E9E9E]">
                {displayAvatar ? (
                  <img
                    src={displayAvatar}
                    alt={post.author_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <DefaultAvatar />
                )}
              </div>
              <span className="truncate font-extrabold text-white">
                {post.author_name}
              </span>
            </div>
            <span className="shrink-0 text-[10px] text-white/60">
              {formatRelativeTime(t, tDate, post.created_at)}
            </span>
          </div>
        </div>
      </div>
    );
  };

  // INSTAGRAM / FACEBOOK FULL FEED CARD
  const renderPostCard = (post: FeedPostItem) => {
    const isLiked = Boolean(activeUser?.id && post.liked_by.includes(activeUser.id));
    const showComments = Boolean(openCommentsPostIds[post.id]);
    const gradient =
      SPORT_GRADIENTS[post.sport || 'Badminton'] || SPORT_GRADIENTS.Badminton;
    const displayAvatar =
      post.user_id && post.user_id === activeUser?.id && currentAuthorAvatar
        ? currentAuthorAvatar
        : post.author_avatar;

    return (
      <article
        key={`post-${post.id}`}
        className="overflow-hidden rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] shadow-sm transition"
      >
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="rounded-full bg-gradient-to-tr from-[#d8ff3e] to-[#7c9a12] p-[2px]">
              <div className="h-9 w-9 overflow-hidden rounded-full bg-[#9E9E9E] border border-white dark:border-[#16171A]">
                {displayAvatar ? (
                  <img
                    src={displayAvatar}
                    alt={post.author_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <DefaultAvatar />
                )}
              </div>
            </div>
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => post.user_id && onOpenProfile?.(post.user_id)}
                className="truncate text-sm font-black text-[#101310] dark:text-[#F7F8F4] hover:underline text-left"
              >
                {post.author_name}
              </button>
              <p className="text-[11px] font-medium text-black/50 dark:text-[#F7F8F4]/55">
                {formatRelativeTime(t, tDate, post.created_at)}
                {post.venue_name ? ` · 📍 ${post.venue_name}` : ''}
              </p>
            </div>
          </div>

          {post.sport && (
            <span className="shrink-0 rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#5d7112] dark:text-[#d8ff3e]">
              {tData(post.sport)}
            </span>
          )}
        </div>

        {hasPhoto(post) ? (
          <div
            onDoubleClick={() => handleToggleLike(post, true)}
            className="relative cursor-pointer overflow-hidden bg-black"
          >
            <PostPhoto
              post={post}
              alt={t('Post attachment')}
              className="max-h-[460px] w-full object-cover"
            />
            {doubleTapHeartId === post.id && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <Heart
                  size={72}
                  className="animate-ping fill-[#d8ff3e] text-[#d8ff3e]"
                />
              </div>
            )}
          </div>
        ) : (
          <div
            onDoubleClick={() => handleToggleLike(post, true)}
            className={`relative cursor-pointer bg-gradient-to-br ${gradient} px-6 py-8 text-white`}
          >
            <p className="whitespace-pre-line text-lg font-black leading-snug tracking-tight">
              {post.content}
            </p>
            {doubleTapHeartId === post.id && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <Heart
                  size={64}
                  className="animate-ping fill-[#d8ff3e] text-[#d8ff3e]"
                />
              </div>
            )}
          </div>
        )}

        <div className="px-5 py-3.5">
          <div className="flex items-center gap-5 text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
            <button
              type="button"
              onClick={() => handleToggleLike(post)}
              className={`flex items-center gap-1.5 transition ${
                isLiked ? 'text-red-500' : 'hover:opacity-75'
              }`}
            >
              <Heart size={18} className={isLiked ? 'fill-red-500' : ''} />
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
              className="flex items-center gap-1.5 transition hover:opacity-75"
            >
              <MessageCircle size={18} />
              <span>{post.comments.length}</span>
            </button>
          </div>

          {hasPhoto(post) && (
            <p className="mt-2.5 text-sm leading-relaxed text-[#101310] dark:text-[#F7F8F4]/90">
              <span className="mr-1.5 font-black">{post.author_name}</span>
              {post.content}
            </p>
          )}

          {showComments && (
            <div className="mt-3 space-y-2 border-t border-black/10 dark:border-white/10 pt-3">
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
                  placeholder={t('Add a comment...')}
                  className="flex-1 rounded-full border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-4 py-2 text-xs font-medium text-[#101310] dark:text-[#F7F8F4] outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAddComment(post)}
                  className="rounded-full bg-[#101310] dark:bg-[#d8ff3e] p-2 text-[#d8ff3e] dark:text-[#101310]"
                >
                  <Send size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      </article>
    );
  };

  // HIGH-ENERGY LFG SQUAD CARD
  const renderLfgCard = (inv: LfgGameInviteItem) => {
    const spotsLeft = Math.max(0, inv.spots_total - inv.spots_taken);
    const fillPct = Math.min(
      100,
      Math.round((inv.spots_taken / Math.max(1, inv.spots_total)) * 100)
    );
    const hasJoined = Boolean(
      activeUser?.id && inv.joined_user_ids.includes(activeUser.id)
    );
    const isHost = Boolean(activeUser?.id && inv.host_id === activeUser.id);
    const displayHostAvatar =
      inv.host_id && inv.host_id === activeUser?.id && currentAuthorAvatar
        ? currentAuthorAvatar
        : inv.host_avatar;
    const matchedVenue = venues.find(
      (v) =>
        String(v.name || '').trim().toLowerCase() ===
        String(inv.venue_name || '').trim().toLowerCase()
    );

    return (
      <article
        key={`lfg-${inv.id}`}
        className="overflow-hidden rounded-3xl border border-[#81971d]/40 dark:border-[#d8ff3e]/30 bg-white dark:bg-[#16171A] shadow-sm transition hover:shadow-md"
      >
        <div className="flex items-center justify-between bg-[#101310] px-5 py-2.5 text-white">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#d8ff3e] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#101310]">
              <Flame size={11} /> {t('Open Squad')}
            </span>
            <span className="text-xs font-black text-[#d8ff3e]">{tData(inv.sport)}</span>
            <span className="text-[11px] text-white/60">· {tData(inv.skill_level)}</span>
          </div>
          <span className="text-[11px] font-semibold text-white/60">
            {formatRelativeTime(t, tDate, inv.created_at)}
          </span>
        </div>

        <div className="p-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border-2 border-[#d8ff3e] bg-[#9E9E9E]">
              {displayHostAvatar ? (
                <img
                  src={displayHostAvatar}
                  alt={inv.host_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <DefaultAvatar />
              )}
            </div>
            <div>
              <p className="text-base font-black text-[#101310] dark:text-[#F7F8F4]">
                {inv.title || t('{sport} Run with {name}', { sport: tData(inv.sport), name: inv.host_name })}
              </p>
              <p className="text-xs text-black/55 dark:text-[#F7F8F4]/60">
                {t('Hosted by')}{' '}
                <strong className="text-[#101310] dark:text-[#F7F8F4]">
                  {inv.host_name}
                </strong>
              </p>
            </div>
          </div>

          {inv.notes && (
            <p className="mt-3 text-xs leading-relaxed text-black/80 dark:text-[#F7F8F4]/85">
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
              <span>{tDate(inv.date) || t('Flexible Date')}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock size={14} className="shrink-0 text-[#81971d] dark:text-[#d8ff3e]" />
              <span>{inv.time_slot || t('Evening')}</span>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center justify-between text-xs font-black">
                <span className="text-[#101310] dark:text-[#F7F8F4]">
                  {t('{taken}/{total} Roster Filled', { taken: inv.spots_taken, total: inv.spots_total })}
                </span>
                <span
                  className={
                    spotsLeft > 0
                      ? 'text-[#6c8115] dark:text-[#d8ff3e]'
                      : 'text-red-500'
                  }
                >
                  {spotsLeft > 0 ? spotsLeft === 1 ? t('1 spot left') : t('{n} spots left', { n: spotsLeft }) : t('Full')}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-[#81971d] dark:bg-[#d8ff3e] transition-all"
                  style={{ width: `${fillPct}%` }}
                />
              </div>
            </div>

            {!isHost && (
              <button
                type="button"
                disabled={!hasJoined && spotsLeft === 0}
                onClick={() => handleJoinLfg(inv)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-black transition ${
                  hasJoined
                    ? 'border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-[#101310] dark:text-[#F7F8F4]'
                    : 'bg-[#d8ff3e] text-[#101310] hover:bg-[#cbf528] disabled:opacity-40'
                }`}
              >
                {hasJoined ? (
                  <>
                    <Check size={14} /> {t('Joined')}
                  </>
                ) : (
                  <>
                    <UserPlus size={14} /> {t('Join Squad')}
                  </>
                )}
              </button>
            )}
          </div>
          {joinError?.id === inv.id && (
            <p role="alert" className="mt-3 text-xs font-bold text-red-600 dark:text-red-400">
              {tError(joinError.error)}
            </p>
          )}
        </div>
      </article>
    );
  };

  return (
    <section
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="mx-auto min-h-[85vh] max-w-6xl px-4 py-6 sm:px-6 lg:px-8"
    >
      {/* STICKY TOP SEARCH + CIRCULAR PLUS BUTTON + TABS */}
      <div className="sticky top-16 z-20 -mx-4 bg-[#f7f8f4]/95 dark:bg-[#0B0B0C]/95 px-4 pb-3 pt-1 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto flex max-w-3xl items-center gap-2.5">
          <div className="relative flex flex-1 items-center">
            <Search
              size={16}
              className="pointer-events-none absolute left-4 text-black/45 dark:text-[#F7F8F4]/50"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('Search players, posts and squads')}
              aria-label={t('Search')}
              className="w-full rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] py-2.5 pl-11 pr-10 text-sm font-semibold text-[#101310] dark:text-[#F7F8F4] placeholder:text-black/45 dark:placeholder:text-[#F7F8F4]/45 shadow-xs outline-none transition focus:border-[#81971d] dark:focus:border-[#d8ff3e]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t('Clear search')}
                className="absolute right-3.5 rounded-full p-1 text-black/45 hover:text-black dark:text-[#F7F8F4]/50 dark:hover:text-white"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* CIRCULAR "+" CREATE BUTTON */}
          <button
            type="button"
            onClick={() => setCreateStep('choose')}
            aria-label={t('Create post or host LFG squad')}
            title={t('Create')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-sm transition hover:scale-105 active:scale-95"
          >
            <Plus size={22} strokeWidth={2.75} />
          </button>
        </div>

        {/* SWIPEABLE & CLICKABLE TABS + SPORT FILTER CHIPS */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-black/10 dark:border-white/10 pb-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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
                      : 'bg-white dark:bg-[#16171A] text-black/65 dark:text-[#F7F8F4]/70 border border-black/10 dark:border-white/10 hover:text-[#101310] dark:hover:text-white'
                  }`}
                >
                  {tab.icon}
                  <span>{tData(tab.label)}</span>
                  {isSearching && count !== null && (
                    <span className="opacity-75">({count})</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {['All', ...SPORTS_OPTIONS.slice(0, 5)].map((sport) => (
              <button
                key={sport}
                type="button"
                onClick={() => setSelectedSportFilter(sport)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  selectedSportFilter === sport
                    ? 'bg-[#eef7cf] dark:bg-[#d8ff3e]/20 text-[#5d7112] dark:text-[#d8ff3e]'
                    : 'text-black/50 dark:text-[#F7F8F4]/55 hover:text-[#101310] dark:hover:text-white'
                }`}
              >
                {tData(sport)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* INSTAGRAM STORIES / LIVE COURT PULSE STRIP */}
      {!isSearching && (
        <div className="mt-4 flex items-center gap-4 overflow-x-auto pb-2 no-scrollbar">
          <button
            type="button"
            onClick={() => setCreateStep('choose')}
            className="group flex shrink-0 flex-col items-center gap-1.5"
          >
            <div className="relative rounded-full bg-gradient-to-tr from-[#d8ff3e] to-[#7c9a12] p-[2.5px]">
              <div className="h-14 w-14 overflow-hidden rounded-full border-2 border-[#f7f8f4] dark:border-[#0B0B0C] bg-[#9E9E9E]">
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
              <span className="absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white dark:border-[#0B0B0C] bg-[#101310] text-[#d8ff3e]">
                <Plus size={12} strokeWidth={3} />
              </span>
            </div>
            <span className="max-w-[68px] truncate text-[11px] font-bold text-[#101310] dark:text-[#F7F8F4]">
              {t('Create')}
            </span>
          </button>

          {visibleLfg
            .filter((inv) => inv.host_id && followedIds.has(inv.host_id))
            .slice(0, 4)
            .map((inv) => (
            <button
              key={`story-lfg-${inv.id}`}
              type="button"
              onClick={() => setActiveTab('lfg')}
              className="flex shrink-0 flex-col items-center gap-1.5"
            >
              <div className="relative rounded-full bg-gradient-to-tr from-[#d8ff3e] via-amber-400 to-emerald-500 p-[2.5px]">
                <div className="h-14 w-14 overflow-hidden rounded-full border-2 border-[#f7f8f4] dark:border-[#0B0B0C] bg-[#9E9E9E]">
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
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-[#101310] px-1.5 py-0.2 text-[8px] font-black uppercase text-[#d8ff3e]">
                  {t('LFG')}
                </span>
              </div>
              <span className="max-w-[68px] truncate text-[11px] font-semibold text-black/75 dark:text-[#F7F8F4]/80">
                {inv.host_name}
              </span>
            </button>
          ))}

          {followedPlayers.map((u) => (
            <button
              key={`story-user-${u.id}`}
              type="button"
              onClick={() => onOpenProfile?.(u.id)}
              className="flex shrink-0 flex-col items-center gap-1.5"
            >
              <div
                className={`relative rounded-full p-[2.5px] ${
                  u.is_certified_coach
                    ? 'bg-gradient-to-tr from-[#d8ff3e] to-lime-500'
                    : 'bg-black/15 dark:bg-white/20'
                }`}
              >
                <div className="h-14 w-14 overflow-hidden rounded-full border-2 border-[#f7f8f4] dark:border-[#0B0B0C] bg-[#9E9E9E]">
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
                {u.is_certified_coach && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-[#d8ff3e] px-1.5 py-0.2 text-[8px] font-black uppercase text-[#101310]">
                    {t('Coach')}
                  </span>
                )}
              </div>
              <span className="max-w-[68px] truncate text-[11px] font-semibold text-black/75 dark:text-[#F7F8F4]/80">
                {u.display_name}
              </span>
            </button>
          ))}

          {following && followedPlayers.length === 0 && (
            <p className="text-xs font-semibold text-black/50 dark:text-[#F7F8F4]/55">
              {t('Players you follow will show up here.')}
            </p>
          )}
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      {loading ? (
        <div className="mt-12 flex flex-col items-center justify-center gap-2 text-xs font-bold text-black/50 dark:text-[#F7F8F4]/55">
          <Loader2 size={24} className="animate-spin text-[#81971d] dark:text-[#d8ff3e]" />
          <span>{t('Loading Motion Feed...')}</span>
        </div>
      ) : (
        <div className="mt-5">
          {/* MATCHING USERS ROW WHEN SEARCHING ON EXPLORE */}
          {isSearching && activeTab === 'all' && filteredUsers.length > 0 && (
            <div className="mb-5 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/55">
                  {t('Players & Coaches ({n})', { n: filteredUsers.length })}
                </p>
                {filteredUsers.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('users')}
                    className="text-xs font-black text-[#81971d] dark:text-[#d8ff3e] hover:underline"
                  >
                    {t('See all')}
                  </button>
                )}
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {filteredUsers.slice(0, 3).map((u) => (
                  <div
                    key={u.id}
                    onClick={() => onOpenProfile?.(u.id)}
                    className="flex items-center gap-2.5 rounded-2xl bg-[#f7f8f4] dark:bg-[#0B0B0C] p-2.5 cursor-pointer transition hover:opacity-80"
                  >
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
                      <p className="truncate text-[10px] text-black/50 dark:text-[#F7F8F4]/55">
                        {u.is_certified_coach ? t('Certified Coach') : tData(u.favorite_sport || 'Member')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 1: INSTAGRAM EXPLORE GRID + LIVE LFG STRIP */}
          {activeTab === 'all' && (
            <div className="space-y-6">
              {filteredLfg.length > 0 && (
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#101310] dark:text-[#F7F8F4]">
                      <Radio size={14} className="text-[#81971d] dark:text-[#d8ff3e]" />
                      <span>{t('Happening Soon · Open Squads')}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('lfg')}
                      className="text-xs font-black text-[#81971d] dark:text-[#d8ff3e] hover:underline"
                    >
                      {t('All Squads ({n})', { n: filteredLfg.length })}
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {filteredLfg.slice(0, 2).map((inv) => renderLfgCard(inv))}
                  </div>
                </div>
              )}

              {filteredPosts.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                  {filteredPosts.map((p, idx) => renderExploreTile(p, idx))}
                </div>
              ) : (
                <div className="rounded-3xl border border-dashed border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] p-10 text-center text-xs font-bold text-black/50 dark:text-[#F7F8F4]/55">
                  {t('No highlights matched your filter.')}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: FACEBOOK / INSTAGRAM TIMELINE + TRENDING COURTS SIDEBAR */}
          {activeTab === 'posts' && (
            <div className="grid gap-6 lg:grid-cols-[1.55fr_0.95fr]">
              <div className="space-y-4">
                {filteredPosts.length > 0 ? (
                  filteredPosts.map((p) => renderPostCard(p))
                ) : (
                  <div className="rounded-3xl border border-dashed border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] p-10 text-center text-xs font-bold text-black/50 dark:text-[#F7F8F4]/55">
                    {t('No posts found.')}
                  </div>
                )}
              </div>

              <aside className="hidden space-y-4 lg:block">
                {venues.length > 0 && (
                  <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-4 shadow-sm">
                    <p className="text-xs font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/55">
                      {t('Trending Courts')}
                    </p>
                    <div className="mt-3 space-y-2.5">
                      {venues.slice(0, 4).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => onOpenVenue?.(v)}
                          className="flex w-full items-center justify-between gap-2 rounded-2xl bg-[#f7f8f4] dark:bg-[#0B0B0C] p-2.5 text-left transition hover:bg-[#eef7cf] dark:hover:bg-white/10"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                              {v.name}
                            </p>
                            <p className="truncate text-[10px] text-black/50 dark:text-[#F7F8F4]/55">
                              {tData(v.sport)} · {tData(v.area)}
                            </p>
                          </div>
                          <ArrowUpRight size={14} className="shrink-0 text-[#81971d] dark:text-[#d8ff3e]" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          )}

          {/* TAB 3: LFG SQUADS */}
          {activeTab === 'lfg' && (
            <div className="mx-auto max-w-3xl space-y-4">
              {filteredLfg.length > 0 ? (
                filteredLfg.map((inv) => renderLfgCard(inv))
              ) : (
                <div className="rounded-3xl border border-dashed border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] p-10 text-center text-xs font-bold text-black/50 dark:text-[#F7F8F4]/55">
                  {t('No open LFG squads yet. Tap the + button to host one!')}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: PLAYERS & COACHES SEARCH RESULTS */}
          {activeTab === 'users' && (
            <div className="mx-auto max-w-3xl">
              {filteredUsers.length > 0 ? (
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
                            {u.bio || tData(u.favorite_sport || 'Motion Player')}
                          </p>
                        </div>
                      </div>

                      {u.is_certified_coach && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-3 py-1 text-[10px] font-black text-[#5d7112] dark:text-[#d8ff3e]">
                          <Trophy size={11} /> {t('Certified Coach')}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : searchingUsers ? (
                <div className="flex justify-center p-10">
                  <Loader2 size={22} className="animate-spin text-[#81971d] dark:text-[#d8ff3e]" />
                </div>
              ) : (
                <div className="rounded-3xl border border-dashed border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] p-10 text-center text-xs font-bold text-black/50 dark:text-[#F7F8F4]/55">
                  {t('No players matched “{query}”.', { query: searchQuery })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MOBILE FLOATING CIRCULAR "+" BUTTON */}
      <button
        type="button"
        onClick={() => setCreateStep('choose')}
        aria-label={t('Create post or host LFG squad')}
        className="fixed bottom-28 right-5 z-30 grid h-14 w-14 place-items-center rounded-full bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-xl ring-4 ring-white/80 dark:ring-[#0B0B0C]/80 transition active:scale-95 sm:hidden"
      >
        <Plus size={26} strokeWidth={2.75} />
      </button>

      {/* RESPONSIVE CREATE POPUP: BOTTOM SHEET ON MOBILE, CENTERED MODAL ON DESKTOP */}
      {createStep !== 'closed' && (
        <div
          onClick={() => setCreateStep('closed')}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-xs transition-opacity sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              sheetStartY.current = e.touches[0].clientY;
            }}
            onTouchMove={(e) => {
              if (sheetStartY.current === null) return;
              const delta = e.touches[0].clientY - sheetStartY.current;
              if (delta > 0) setSheetDragY(delta);
            }}
            onTouchEnd={() => {
              if (sheetDragY > 110) {
                setCreateStep('closed');
              }
              sheetStartY.current = null;
              setSheetDragY(0);
            }}
            style={{
              transform: sheetDragY > 0 ? `translateY(${sheetDragY}px)` : undefined,
            }}
            className="w-full max-w-lg rounded-t-3xl border-t border-black/10 dark:border-white/15 bg-white dark:bg-[#16171A] p-5 pb-8 shadow-2xl transition-transform duration-200 sm:rounded-3xl sm:border sm:p-6"
          >
            {/* Mobile Bottom-Sheet Drag Handle Pill */}
            <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {createStep !== 'choose' && (
                  <button
                    type="button"
                    onClick={() => setCreateStep('choose')}
                    aria-label={t('Back to options')}
                    className="rounded-full p-1.5 text-black/60 hover:bg-black/5 dark:text-[#F7F8F4]/70 dark:hover:bg-white/10"
                  >
                    <ChevronLeft size={18} />
                  </button>
                )}
                <h2 className="text-lg font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
                  {createStep === 'choose'
                    ? t('Create on Motion')
                    : createStep === 'post'
                    ? t('New Highlight Post')
                    : t('Host an LFG Squad')}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setCreateStep('closed')}
                aria-label={t('Close')}
                className="rounded-full bg-black/5 dark:bg-white/10 p-2 text-black/60 hover:text-black dark:text-[#F7F8F4]/70 dark:hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            {createStep === 'choose' && (
              <div className="mt-3 flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => setCreateStep('post')}
                  className="group flex w-full items-center gap-3.5 rounded-2xl px-3 py-3 text-left transition hover:bg-[#f7f8f4] dark:hover:bg-white/5 active:scale-[0.99]"
                >
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] transition group-hover:scale-105">
                    <ImageIcon size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold text-[#101310] dark:text-[#F7F8F4]">
                      {t('Create Highlight Post')}
                    </p>
                    <p className="text-xs text-black/55 dark:text-[#F7F8F4]/60">
                      {t('Share a photo, match score, or court update')}
                    </p>
                  </div>
                  <ChevronRight
                    size={16}
                    className="shrink-0 text-black/35 dark:text-white/35 transition group-hover:translate-x-0.5 group-hover:text-black dark:group-hover:text-white"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setCreateStep('lfg')}
                  className="group flex w-full items-center gap-3.5 rounded-2xl px-3 py-3 text-left transition hover:bg-[#f7f8f4] dark:hover:bg-white/5 active:scale-[0.99]"
                >
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#d8ff3e] text-[#101310] transition group-hover:scale-105">
                    <Users size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold text-[#101310] dark:text-[#F7F8F4]">
                      {t('Host an LFG Squad')}
                    </p>
                    <p className="text-xs text-black/55 dark:text-[#F7F8F4]/60">
                      {t('Recruit players, set skill level, and fill spots')}
                    </p>
                  </div>
                  <ChevronRight
                    size={16}
                    className="shrink-0 text-black/35 dark:text-white/35 transition group-hover:translate-x-0.5 group-hover:text-black dark:group-hover:text-white"
                  />
                </button>
              </div>
            )}

            {createStep === 'post' && (
              <form onSubmit={handleCreatePost} className="mt-4">
                <div className="flex gap-3">
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-black/10 dark:border-white/10 bg-[#9E9E9E]">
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

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-[#101310] dark:text-[#F7F8F4]">
                      {currentAuthorName}
                    </p>

                    <textarea
                      rows={4}
                      required
                      autoFocus
                      value={postContent}
                      onChange={(e) => setPostContent(e.target.value)}
                      placeholder={t('Share what went down on court...')}
                      className="mt-1 w-full resize-none border-0 bg-transparent p-0 text-[15px] leading-relaxed text-[#101310] dark:text-[#F7F8F4] placeholder:text-black/40 dark:placeholder:text-[#F7F8F4]/40 focus:outline-none focus:ring-0"
                    />

                    {photoError && (
                      <p role="alert" className="mt-2 text-xs font-bold text-red-600 dark:text-red-400">
                        {t("This photo couldn't be opened. Please try a JPG or PNG.")}
                      </p>
                    )}
                    {postImageUrl && (
                      <div className="relative mt-2 overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
                        <img
                          src={postImageUrl}
                          alt={t('Upload preview')}
                          className="max-h-56 w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setPostImageUrl('')}
                          aria-label={t('Remove photo')}
                          className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white transition hover:bg-black"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )}

                    {/* Sport dropdown + optional venue pill */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <MotionSelect
                        value={postSport}
                        onChange={setPostSport}
                        placeholder={t('Select a sport')}
                        options={[
                          { value: '', label: t('Select a sport') },
                          ...SPORTS_OPTIONS.map((s) => ({ value: s, label: tData(s) })),
                        ]}
                      />

                      <div className="relative min-w-[150px] flex-1">
                        <MapPin
                          size={13}
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black/40 dark:text-[#F7F8F4]/40"
                        />
                        <input
                          type="text"
                          value={postVenueTag}
                          onChange={(e) => setPostVenueTag(e.target.value)}
                          placeholder={t('Tag venue (optional)')}
                          className="w-full rounded-full border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] py-1.5 pl-8 pr-3.5 text-xs text-[#101310] dark:text-[#F7F8F4] placeholder:text-black/45 dark:placeholder:text-[#F7F8F4]/45 outline-none transition focus:border-[#81971d] dark:focus:border-[#d8ff3e]"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer toolbar: clear Add photo button + compact Post button */}
                <div className="mt-4 flex items-center justify-between border-t border-black/10 dark:border-white/10 pt-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLocalImagePick}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <ImageIcon
                      size={18}
                      className="text-[#81971d] dark:text-[#d8ff3e]"
                    />
                    <span>{postImageUrl ? t('Change photo') : t('Add photo')}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={isPublishingPost || !postContent.trim()}
                    className="rounded-full bg-[#d8ff3e] px-5 py-2 text-xs font-black text-[#101310] transition hover:bg-[#cbf528] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isPublishingPost ? t('Posting...') : t('Post')}
                  </button>
                </div>
              </form>
            )}

            {createStep === 'lfg' && (
              <form onSubmit={handleCreateLfg} className="mt-4 space-y-3 text-xs">
                <MotionSelect
                  fullWidth
                  size="md"
                  value={lfgSport}
                  onChange={setLfgSport}
                  options={SPORTS_OPTIONS.map((s) => ({ value: s, label: tData(s) }))}
                />

                <MotionSelect
                  fullWidth
                  size="md"
                  value={lfgSkill}
                  onChange={setLfgSkill}
                  options={[
                    { value: 'All Levels', label: t('All Levels') },
                    { value: 'Beginner', label: t('Beginner') },
                    { value: 'Intermediate', label: t('Intermediate') },
                    { value: 'Competitive', label: t('Competitive') },
                  ]}
                />

                <input
                  type="text"
                  required
                  value={lfgVenueName}
                  onChange={(e) => setLfgVenueName(e.target.value)}
                  placeholder={t('Venue / Court name')}
                  className="w-full rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2.5 font-semibold text-[#101310] dark:text-[#F7F8F4] outline-none"
                />

                <div className="flex items-center gap-2.5">
                  <label className="flex shrink-0 items-center gap-1.5 font-bold text-[#101310] dark:text-[#F7F8F4]">
                    <span>{t('Spots:')}</span>
                    <input
                      type="number"
                      min={2}
                      max={20}
                      value={lfgSpotsTotal}
                      onChange={(e) => setLfgSpotsTotal(Number(e.target.value))}
                      className="w-16 rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-2.5 py-2 text-center font-black outline-none"
                    />
                  </label>

                  <input
                    type="text"
                    value={lfgNotes}
                    onChange={(e) => setLfgNotes(e.target.value)}
                    placeholder={t('Notes (e.g. Need 2 more for doubles)')}
                    className="min-w-0 flex-1 rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 font-medium text-[#101310] dark:text-[#F7F8F4] outline-none"
                  />
                </div>

                {lfgError ? (
                  <p role="alert" className="text-xs font-bold text-red-600 dark:text-red-400">
                    {tError(lfgError)}
                  </p>
                ) : null}
                <button
                  type="submit"
                  disabled={isPublishingLfg}
                  className="w-full rounded-full bg-[#d8ff3e] py-3 font-black text-[#101310] transition hover:bg-[#cbf528] disabled:opacity-40"
                >
                  {isPublishingLfg ? t('Publishing...') : t('Publish LFG Squad')}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* INSTAGRAM LIGHTBOX MODAL WHEN CLICKING AN EXPLORE TILE */}
      {selectedModalPost && (
        <div
          onClick={() => setSelectedModalPost(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/15 bg-white dark:bg-[#16171A] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setSelectedModalPost(null)}
              className="absolute right-3 top-3 z-10 rounded-full bg-black/65 p-2 text-white hover:bg-black"
            >
              <X size={16} />
            </button>
            {renderPostCard(selectedModalPost)}
          </div>
        </div>
      )}
    </section>
  );
}