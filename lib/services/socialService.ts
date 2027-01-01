import { supabase } from '@/lib/supabase';
import type { SportEntry } from '@/lib/services/profileService';

/** The profile fields other players may see. Never add email or phone here. */
export type PublicProfile = {
  id: string;
  display_name: string;
  full_name: string;
  avatar_url: string;
  bio: string;
  home_area: string;
  handedness: string;
  preferred_format: string;
  sports: SportEntry[];
  gear: string[];
};

export type FollowSummary = {
  followers: number;
  following: number;
  isFollowing: boolean;
  followsYou: boolean;
};

export type PlayerPost = {
  id: string;
  content: string;
  image_url: string | null;
  has_inline_photo: boolean;
  likes_count: number;
  comment_count: number;
  created_at: string;
};

export const PUBLIC_PROFILE_COLUMNS =
  'id, display_name, full_name, avatar_url, bio, home_area, handedness, preferred_format, sports, gear';

export const toPublicProfile = (row: any): PublicProfile => ({
  id: String(row.id),
  display_name: row.display_name || row.full_name || 'Motion Player',
  full_name: row.full_name || '',
  avatar_url: row.avatar_url || '',
  bio: row.bio || '',
  home_area: row.home_area || '',
  handedness: row.handedness || '',
  preferred_format: row.preferred_format || '',
  sports: Array.isArray(row.sports) ? row.sports : [],
  gear: Array.isArray(row.gear) ? row.gear : [],
});

export type PostParticipant = {
  id: string;
  post_id: string;
  user_id: string;
  user_name: string;
  user_avatar?: string;
  status: 'pending' | 'approved' | 'declined';
  created_at: string;
};

export type CommunityPost = {
  id: string;
  author_id: string;
  author_name: string;
  author_avatar?: string;
  post_type: 'lobby' | 'general';
  sport: string;
  skill_level: string;
  area: string;
  venue_id?: string | null;
  venue_name?: string | null;
  game_date?: string | null;
  time_slot?: string | null;
  spots_total: number;
  content: string;
  gear_tag?: string | null;
  created_at: string;
  participants: PostParticipant[];
};

const inlinePhotos = new Map<string, Promise<string | null>>();

/** Every feed_posts column except image_url, which can hold a whole photo. */
export const FEED_POST_COLUMNS =
  'id, user_id, author_name, author_avatar, sport, venue_name, content, likes_count, liked_by, comments, created_at';

export const socialService = {
  /**
   * Where the newest posts' photos are: a link, or stored inside the post. Those
   * are only named here, and loaded one by one with getInlinePhoto.
   */
  async getPostPhotos(
    limit: number,
    authorId?: string
  ): Promise<{ urls: Map<string, string>; inlineIds: Set<string> }> {
    const newest = (columns: string) => {
      const query = supabase
        .from('feed_posts')
        .select(columns)
        .order('created_at', { ascending: false })
        .limit(limit);
      return authorId ? query.eq('user_id', authorId) : query;
    };
    const [linked, inline] = await Promise.all([
      newest('id, image_url').not('image_url', 'like', 'data:%'),
      newest('id').like('image_url', 'data:%'),
    ]);
    if (linked.error) throw linked.error;
    if (inline.error) throw inline.error;
    return {
      urls: new Map((linked.data as any[]).map((p) => [String(p.id), p.image_url])),
      inlineIds: new Set((inline.data as any[]).map((p) => String(p.id))),
    };
  },

  /** A photo stored inside its post, downloaded at most once per visit. */
  getInlinePhoto(postId: string): Promise<string | null> {
    const cached = inlinePhotos.get(postId);
    if (cached) return cached;
    const load = (async () => {
      const { data, error } = await supabase
        .from('feed_posts')
        .select('image_url')
        .eq('id', postId)
        .single();
      if (error) throw error;
      return data.image_url as string | null;
    })();
    inlinePhotos.set(postId, load);
    load.catch(() => inlinePhotos.delete(postId)); // allow another try
    return load;
  },

  /** Uploads a post's photo and returns its link, or the photo itself if that fails. */
  async uploadPostPhoto(userId: string, dataUrl: string): Promise<string> {
    const blob = await (await fetch(dataUrl)).blob();
    // The avatars bucket already lets users save into their own folder
    const path = `${userId}/post-${Date.now()}.jpg`;
    const { error } = await supabase.storage
      .from('avatars')
      .upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) {
      console.warn('Post photo upload fallback:', error.message);
      return dataUrl;
    }
    return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  },

  /** Search every player by name or bio, not just those already loaded. */
  async searchPlayers(query: string, limit = 30): Promise<PublicProfile[]> {
    // Characters with a meaning in the filter syntax become "any one character"
    const term = query.trim().replace(/[\\%*"(),]/g, '_');
    if (!term) return [];
    const { data, error } = await supabase
      .from('profiles')
      .select(PUBLIC_PROFILE_COLUMNS)
      .or(
        ['display_name', 'full_name', 'bio']
          .map((column) => `${column}.ilike."%${term}%"`)
          .join(',')
      )
      .order('display_name')
      .limit(limit);

    if (error) throw error;
    return (data || []).map(toPublicProfile);
  },

  async getProfiles(ids: string[]): Promise<PublicProfile[]> {
    if (ids.length === 0) return [];
    const { data, error } = await supabase
      .from('profiles')
      .select(PUBLIC_PROFILE_COLUMNS)
      .in('id', ids);
    if (error) throw error;
    return (data || []).map(toPublicProfile);
  },

  async getPlayer(playerId: string): Promise<{
    profile: PublicProfile | null;
    isCoach: boolean;
    posts: PlayerPost[];
    postCount: number;
  }> {
    const [profileRes, coachRes, postsRes, photos] = await Promise.all([
      supabase
        .from('profiles')
        .select(PUBLIC_PROFILE_COLUMNS)
        .eq('id', playerId)
        .maybeSingle(),
      supabase
        .from('coach_venue_affiliations')
        .select('coach_user_id')
        .eq('coach_user_id', playerId)
        .is('venue_id', null)
        .eq('status', 'approved')
        .limit(1),
      supabase
        .from('feed_posts')
        .select('id, content, likes_count, comments, created_at', {
          count: 'exact',
        })
        .eq('user_id', playerId)
        .order('created_at', { ascending: false })
        .limit(30),
      this.getPostPhotos(30, playerId).catch((err) => {
        console.error('Post photos error:', err);
        return null;
      }),
    ]);

    if (profileRes.error) throw profileRes.error;
    return {
      profile: profileRes.data ? toPublicProfile(profileRes.data) : null,
      isCoach: Boolean(coachRes.data?.length),
      posts: (postsRes.data || []).map((p: any) => ({
        id: String(p.id),
        content: p.content || '',
        image_url: photos?.urls.get(String(p.id)) ?? null,
        has_inline_photo: photos?.inlineIds.has(String(p.id)) ?? false,
        likes_count: Number(p.likes_count || 0),
        comment_count: Array.isArray(p.comments) ? p.comments.length : 0,
        created_at: p.created_at,
      })),
      postCount: postsRes.count ?? 0,
    };
  },

  async getFollowing(userId: string): Promise<PublicProfile[]> {
    const { data, error } = await supabase
      .from('follows')
      .select(`profile:profiles!follows_following_id_fkey(${PUBLIC_PROFILE_COLUMNS})`)
      .eq('follower_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map((row: any) => toPublicProfile(row.profile));
  },

  async getFollowers(userId: string): Promise<PublicProfile[]> {
    const { data, error } = await supabase
      .from('follows')
      .select(`profile:profiles!follows_follower_id_fkey(${PUBLIC_PROFILE_COLUMNS})`)
      .eq('following_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map((row: any) => toPublicProfile(row.profile));
  },

  async getFollowSummary(
    playerId: string,
    viewerId: string
  ): Promise<FollowSummary> {
    // Plain selects rather than HEAD requests, which drop the error message
    const count = () =>
      supabase.from('follows').select('follower_id', { count: 'exact' }).limit(1);
    const results = await Promise.all([
      count().eq('following_id', playerId),
      count().eq('follower_id', playerId),
      count().eq('follower_id', viewerId).eq('following_id', playerId),
      count().eq('follower_id', playerId).eq('following_id', viewerId),
    ]);
    const failed = results.find((r) => r.error);
    if (failed?.error) throw failed.error;
    const [followers, following, isFollowing, followsYou] = results.map(
      (r) => r.count ?? 0
    );
    return {
      followers,
      following,
      isFollowing: isFollowing > 0,
      followsYou: followsYou > 0,
    };
  },

  async follow(followerId: string, followingId: string): Promise<void> {
    const { error } = await supabase
      .from('follows')
      .insert({ follower_id: followerId, following_id: followingId });
    // 23505: already following, e.g. from another tab
    if (error && error.code !== '23505') throw error;
  },

  /** Also removes a follower, when called with that follower's id first. */
  async unfollow(followerId: string, followingId: string): Promise<void> {
    const { error } = await supabase
      .from('follows')
      .delete()
      .eq('follower_id', followerId)
      .eq('following_id', followingId);
    if (error) throw error;
  },

  async getCommunityPosts(): Promise<CommunityPost[]> {
    const [{ data: posts, error: postErr }, { data: parts }] = await Promise.all([
      supabase
        .from('community_posts')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('post_participants')
        .select('*')
        .order('created_at', { ascending: true }),
    ]);

    if (postErr) {
      console.error('Error loading community posts:', postErr);
      return [];
    }

    const partsByPost = new Map<string, PostParticipant[]>();
    (parts || []).forEach((p: any) => {
      const list = partsByPost.get(p.post_id) || [];
      list.push(p as PostParticipant);
      partsByPost.set(p.post_id, list);
    });

    return (posts || []).map((post: any) => ({
      ...post,
      participants: partsByPost.get(post.id) || [],
    })) as CommunityPost[];
  },

  async createPost(payload: {
    author_id: string;
    author_name: string;
    author_avatar?: string;
    post_type: 'lobby' | 'general';
    sport: string;
    skill_level?: string;
    area?: string;
    venue_id?: string | null;
    venue_name?: string | null;
    game_date?: string | null;
    time_slot?: string | null;
    spots_total?: number;
    content: string;
    gear_tag?: string | null;
  }): Promise<{ success: boolean; error?: string }> {
    const { error } = await supabase.from('community_posts').insert({
      author_id: payload.author_id,
      author_name: payload.author_name,
      author_avatar: payload.author_avatar || '',
      post_type: payload.post_type,
      sport: payload.sport,
      skill_level: payload.skill_level || 'All',
      area: payload.area || 'Sukhumvit',
      venue_id: payload.venue_id || null,
      venue_name: payload.venue_name || null,
      game_date: payload.game_date || null,
      time_slot: payload.time_slot || null,
      spots_total: payload.spots_total || 4,
      content: payload.content.trim(),
      gear_tag: payload.gear_tag?.trim() || null,
    });

    if (error) return { success: false, error: error.message };
    return { success: true };
  },

  async deletePost(postId: string): Promise<boolean> {
    const { error } = await supabase
      .from('community_posts')
      .delete()
      .eq('id', postId);
    return !error;
  },

  async requestJoinLobby(
    postId: string,
    userId: string,
    userName: string,
    userAvatar?: string
  ): Promise<{ success: boolean; error?: string }> {
    const { error } = await supabase.from('post_participants').insert({
      post_id: postId,
      user_id: userId,
      user_name: userName,
      user_avatar: userAvatar || '',
      status: 'pending',
    });

    if (error) return { success: false, error: error.message };
    return { success: true };
  },

  async updateParticipantStatus(
    participantId: string,
    status: 'approved' | 'declined'
  ): Promise<boolean> {
    if (status === 'declined') {
      const { error } = await supabase
        .from('post_participants')
        .delete()
        .eq('id', participantId);
      return !error;
    }

    const { error } = await supabase
      .from('post_participants')
      .update({ status: 'approved' })
      .eq('id', participantId);
    return !error;
  },

  async leaveLobby(postId: string, userId: string): Promise<boolean> {
    const { error } = await supabase
      .from('post_participants')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);
    return !error;
  },
};