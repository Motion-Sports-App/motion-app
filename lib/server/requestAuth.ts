import { createClient } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';
import { supabaseKey, supabaseUrl } from '@/lib/supabase';

const options = { auth: { persistSession: false, autoRefreshToken: false } };

/** Full database access, or null when the key isn't set. Check permissions before using it. */
export function getAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  return key ? createClient(supabaseUrl!, key, options) : null;
}

/** Who sent a request. `db` acts as that person, so the database's own rules apply. */
export async function getRequestUser(req: NextRequest) {
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return { hasToken: false, user: null };
  const db = createClient(supabaseUrl!, supabaseKey!, {
    ...options,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data } = await db.auth.getUser(token);
  const account = data.user;
  if (!account?.email || !account.email_confirmed_at) return { hasToken: true, user: null };
  return { hasToken: true, user: { id: account.id, email: account.email, db } };
}

export const sameEmail = (a?: string | null, b?: string | null) =>
  Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
