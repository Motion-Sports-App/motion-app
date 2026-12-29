import { supabase } from '@/lib/supabase';
import { socialService, type PublicProfile } from '@/lib/services/socialService';

export const MAX_MESSAGE_LENGTH = 2000;
export const MESSAGE_PAGE_SIZE = 50;

export type DirectMessage = {
  id: number;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
};

export type Conversation = {
  partner: PublicProfile;
  sender_id: string;
  body: string;
  created_at: string;
  unread_count: number;
};

// Tells the rest of this page about the user's own changes right away, so badges
// stay correct even if the live connection is down.
const localListeners = new Set<() => void>();
const notifyLocal = () => localListeners.forEach((listener) => listener());

export const messageService = {
  async getConversations(): Promise<Conversation[]> {
    const { data, error } = await supabase.rpc('my_conversations');
    if (error) throw error;
    const rows = (data || []) as any[];
    const profiles = await socialService.getProfiles(rows.map((r) => r.partner_id));
    const byId = new Map(profiles.map((p) => [p.id, p]));

    return rows
      .flatMap((r) => {
        const partner = byId.get(r.partner_id);
        return partner
          ? [{
              partner,
              sender_id: r.sender_id,
              body: r.body,
              created_at: r.created_at,
              unread_count: Number(r.unread_count),
            }]
          : [];
      })
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  },

  /** One page of a chat, oldest first. Pass `beforeId` for earlier messages. */
  async getMessages(
    userId: string,
    partnerId: string,
    beforeId?: number
  ): Promise<DirectMessage[]> {
    let query = supabase
      .from('messages')
      .select('*')
      .or(
        `and(sender_id.eq.${userId},recipient_id.eq.${partnerId}),` +
          `and(sender_id.eq.${partnerId},recipient_id.eq.${userId})`
      )
      .order('id', { ascending: false })
      .limit(MESSAGE_PAGE_SIZE);
    if (beforeId) query = query.lt('id', beforeId);

    const { data, error } = await query;
    if (error) throw error;
    return ((data || []) as DirectMessage[]).reverse();
  },

  async send(senderId: string, recipientId: string, body: string): Promise<DirectMessage> {
    const { data, error } = await supabase
      .from('messages')
      .insert({ sender_id: senderId, recipient_id: recipientId, body: body.trim() })
      .select('*')
      .single();
    if (error) throw error;
    notifyLocal();
    return data as DirectMessage;
  },

  async markRead(userId: string, partnerId: string): Promise<void> {
    const { error } = await supabase
      .from('messages')
      .update({ read_at: new Date().toISOString() })
      .eq('recipient_id', userId)
      .eq('sender_id', partnerId)
      .is('read_at', null);
    if (error) throw error;
    notifyLocal();
  },

  async getUnreadCount(userId: string): Promise<number> {
    const { count, error } = await supabase
      .from('messages')
      .select('id', { count: 'exact' })
      .eq('recipient_id', userId)
      .is('read_at', null)
      .limit(1);
    if (error) throw error;
    return count ?? 0;
  },

  /**
   * Runs `onChange` when one of the user's messages is sent or read, and when
   * they return to the tab in case the live connection dropped meanwhile.
   */
  subscribe(onChange: () => void): () => void {
    const channel = supabase
      .channel(`messages-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        onChange
      )
      .subscribe();
    const onVisible = () => {
      if (document.visibilityState === 'visible') onChange();
    };
    document.addEventListener('visibilitychange', onVisible);
    localListeners.add(onChange);
    return () => {
      localListeners.delete(onChange);
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(channel);
    };
  },
};
