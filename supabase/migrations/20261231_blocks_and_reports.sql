-- Blocking and reporting players. Run once in the Supabase SQL editor,
-- after 20261229_follows.sql and 20261230_messages.sql.

begin;

-- BLOCKS ---------------------------------------------------------------------

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);

create index if not exists blocks_blocked_id_idx on public.blocks (blocked_id);

alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;
grant select, delete on public.blocks to authenticated;
grant insert (blocker_id, blocked_id) on public.blocks to authenticated;

drop policy if exists "Users manage their own blocks" on public.blocks;
create policy "Users manage their own blocks"
  on public.blocks for all to authenticated
  using (blocker_id = (select auth.uid()))
  with check (blocker_id = (select auth.uid()));

-- Is there a block, in either direction, between the signed-in user and `other`?
create or replace function public.blocked_with(other uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = auth.uid() and blocked_id = other)
       or (blocker_id = other and blocked_id = auth.uid())
  );
$$;

-- Everyone the signed-in user should not see, and whether they did the blocking.
create or replace function public.my_blocks()
returns table (player_id uuid, blocked_by_me boolean)
language sql stable security definer set search_path = ''
as $$
  select
    case when blocker_id = auth.uid() then blocked_id else blocker_id end,
    bool_or(blocker_id = auth.uid())
  from public.blocks
  where auth.uid() in (blocker_id, blocked_id)
  group by 1;
$$;

revoke all on function public.blocked_with(uuid) from public, anon;
revoke all on function public.my_blocks() from public, anon;
grant execute on function public.blocked_with(uuid) to authenticated;
grant execute on function public.my_blocks() to authenticated;

-- Blocking someone makes both people unfollow each other.
create or replace function public.unfollow_on_block()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and following_id = new.blocked_id)
     or (follower_id = new.blocked_id and following_id = new.blocker_id);
  return new;
end;
$$;

drop trigger if exists unfollow_on_block on public.blocks;
create trigger unfollow_on_block
  after insert on public.blocks
  for each row execute function public.unfollow_on_block();

-- No new follows or messages while a block exists, in either direction.
drop policy if exists "Users can follow as themselves" on public.follows;
create policy "Users can follow as themselves"
  on public.follows for insert to authenticated
  with check (
    follower_id = (select auth.uid()) and not public.blocked_with(following_id)
  );

drop policy if exists "Users can send messages as themselves" on public.messages;
create policy "Users can send messages as themselves"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid()) and not public.blocked_with(recipient_id)
  );

-- REPORTS --------------------------------------------------------------------

-- Keep this list in step with SUPER_ADMINS in components/MotionAdminCenter.tsx.
create or replace function public.is_motion_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users
    where id = auth.uid()
      and email_confirmed_at is not null
      and lower(email) in (
        'darylhsu45@gmail.com',
        'mingtan0403@gmail.com',
        'motionsportsapp@gmail.com',
        'kvorakijkamjorn@gmail.com'
      )
  );
$$;

revoke all on function public.is_motion_admin() from public, anon;
grant execute on function public.is_motion_admin() to authenticated;

create table if not exists public.reports (
  id          bigint generated always as identity primary key,
  -- Kept without a name if the reporter deletes their account
  reporter_id uuid references public.profiles (id) on delete set null,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  reason      text not null check (
    reason in ('spam', 'harassment', 'inappropriate', 'impersonation', 'scam', 'other')
  ),
  details     text not null default '' check (char_length(details) <= 1000),
  status      text not null default 'open' check (status in ('open', 'resolved')),
  created_at  timestamptz not null default now(),
  constraint reports_not_self check (reporter_id <> reported_id)
);

-- One open report per person about the same player, so reports can't be spammed
create unique index if not exists reports_one_open_idx
  on public.reports (reporter_id, reported_id) where status = 'open';
create index if not exists reports_reported_id_idx on public.reports (reported_id);

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
grant insert (reporter_id, reported_id, reason, details) on public.reports to authenticated;
grant update (status) on public.reports to authenticated;

drop policy if exists "Users can report as themselves" on public.reports;
create policy "Users can report as themselves"
  on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));

drop policy if exists "Only Motion admins can read reports" on public.reports;
create policy "Only Motion admins can read reports"
  on public.reports for select to authenticated
  using ((select public.is_motion_admin()));

drop policy if exists "Only Motion admins can resolve reports" on public.reports;
create policy "Only Motion admins can resolve reports"
  on public.reports for update to authenticated
  using ((select public.is_motion_admin()))
  with check ((select public.is_motion_admin()));

commit;
