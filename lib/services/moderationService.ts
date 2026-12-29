import { supabase } from '@/lib/supabase';
import {
  PUBLIC_PROFILE_COLUMNS,
  toPublicProfile,
  type PublicProfile,
} from '@/lib/services/socialService';

export const REPORT_REASONS = [
  { value: 'spam', label: 'Spam or fake account' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'inappropriate', label: 'Inappropriate photos or posts' },
  { value: 'impersonation', label: 'Pretending to be someone else' },
  { value: 'scam', label: 'Scam or fraud' },
  { value: 'other', label: 'Something else' },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]['value'];
export type ReportStatus = 'open' | 'resolved';

export type PlayerReport = {
  id: number;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  created_at: string;
  reporter: PublicProfile | null;
  reported: PublicProfile;
};

/** 'by-me' wins if both people blocked each other, so they can still unblock. */
export type BlockState = 'none' | 'by-me' | 'by-them';

export const moderationService = {
  /** Everyone hidden from the signed-in user by a block in either direction. */
  async getBlocks(): Promise<Map<string, BlockState>> {
    const { data, error } = await supabase.rpc('my_blocks');
    if (error) throw error;
    return new Map(
      ((data || []) as { player_id: string; blocked_by_me: boolean }[]).map((b) => [
        b.player_id,
        b.blocked_by_me ? 'by-me' : 'by-them',
      ])
    );
  },

  async getBlockedPlayers(userId: string): Promise<PublicProfile[]> {
    const { data, error } = await supabase
      .from('blocks')
      .select(`profile:profiles!blocks_blocked_id_fkey(${PUBLIC_PROFILE_COLUMNS})`)
      .eq('blocker_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map((row: any) => toPublicProfile(row.profile));
  },

  async block(userId: string, playerId: string): Promise<void> {
    const { error } = await supabase
      .from('blocks')
      .insert({ blocker_id: userId, blocked_id: playerId });
    // 23505: already blocked, e.g. from another tab
    if (error && error.code !== '23505') throw error;
  },

  async unblock(userId: string, playerId: string): Promise<void> {
    const { error } = await supabase
      .from('blocks')
      .delete()
      .eq('blocker_id', userId)
      .eq('blocked_id', playerId);
    if (error) throw error;
  },

  async report(
    userId: string,
    playerId: string,
    reason: ReportReason,
    details: string
  ): Promise<void> {
    const { error } = await supabase.from('reports').insert({
      reporter_id: userId,
      reported_id: playerId,
      reason,
      details: details.trim(),
    });
    // 23505: this user's earlier report is still waiting to be reviewed
    if (error && error.code !== '23505') throw error;
  },

  /** Admins only: the database returns nothing to anyone else. */
  async getReports(): Promise<PlayerReport[]> {
    const { data, error } = await supabase
      .from('reports')
      .select(
        `id, reason, details, status, created_at,
         reporter:profiles!reports_reporter_id_fkey(${PUBLIC_PROFILE_COLUMNS}),
         reported:profiles!reports_reported_id_fkey(${PUBLIC_PROFILE_COLUMNS})`
      )
      .order('id', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data || []).map((row: any) => ({
      ...row,
      reporter: row.reporter ? toPublicProfile(row.reporter) : null,
      reported: toPublicProfile(row.reported),
    }));
  },

  async setReportStatus(reportId: number, status: ReportStatus): Promise<void> {
    const { error } = await supabase
      .from('reports')
      .update({ status })
      .eq('id', reportId);
    if (error) throw error;
  },
};
