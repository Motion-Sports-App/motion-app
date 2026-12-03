import { supabase } from '@/lib/supabase';
import type { UserProfile } from '@/lib/services/profileService';

export type Friendship = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
};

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

export const socialService = {
  async getAllPlayers(): Promise<UserProfile[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('Error loading players:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      ...row,
      display_name:
        row.display_name ||
        row.full_name ||
        row.email?.split('@')[0] ||
        'Player',
      avatar_url: row.avatar_url || '',
      bio: row.bio || '',
      home_area: row.home_area || '',
      handedness: row.handedness || 'Right-handed',
      preferred_format: row.preferred_format || 'Doubles',
      open_to_match: row.open_to_match ?? true,
      sports: Array.isArray(row.sports) ? row.sports : [],
      gear: Array.isArray(row.gear) ? row.gear : [],
    }));
  },

  async getFriendships(userId: string): Promise<Friendship[]> {
    if (!userId) return [];
    const { data, error } = await supabase
      .from('friendships')
      .select('*')
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error loading friendships:', error);
      return [];
    }
    return (data || []) as Friendship[];
  },

  async sendFriendRequest(
    requesterId: string,
    addresseeId: string
  ): Promise<{ success: boolean; error?: string }> {
    const { error } = await supabase.from('friendships').insert({
      requester_id: requesterId,
      addressee_id: addresseeId,
      status: 'pending',
    });

    if (error) return { success: false, error: error.message };
    return { success: true };
  },

  async respondToFriendRequest(
    friendshipId: string,
    status: 'accepted' | 'declined'
  ): Promise<{ success: boolean; error?: string }> {
    if (status === 'declined') {
      const { error } = await supabase
        .from('friendships')
        .delete()
        .eq('id', friendshipId);
      if (error) return { success: false, error: error.message };
      return { success: true };
    }

    const { error } = await supabase
      .from('friendships')
      .update({ status: 'accepted', updated_at: new Date().toISOString() })
      .eq('id', friendshipId);

    if (error) return { success: false, error: error.message };
    return { success: true };
  },

  async removeFriendship(friendshipId: string): Promise<boolean> {
    const { error } = await supabase
      .from('friendships')
      .delete()
      .eq('id', friendshipId);
    return !error;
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