-- Instagram-style follows. Run once in the Supabase SQL editor.
-- Following is one-way and instant: no request or approval step.

begin;

create table if not exists public.follows (
  follower_id  uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint follows_not_self check (follower_id <> following_id)
);

create index if not exists follows_following_id_idx
  on public.follows (following_id);

alter table public.follows enable row level security;

grant select, insert, delete on public.follows to authenticated;

drop policy if exists "Signed-in users can view follows" on public.follows;
create policy "Signed-in users can view follows"
  on public.follows for select to authenticated
  using (true);

drop policy if exists "Users can follow as themselves" on public.follows;
create policy "Users can follow as themselves"
  on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()));

-- Covers both unfollowing someone and removing one of your own followers.
drop policy if exists "Users can unfollow or remove a follower" on public.follows;
create policy "Users can unfollow or remove a follower"
  on public.follows for delete to authenticated
  using ((select auth.uid()) in (follower_id, following_id));

-- Carry over the old friends list. Accepted friends follow each other; a
-- pending request becomes a one-way follow. `friendships` is left untouched.
insert into public.follows (follower_id, following_id)
select pairs.follower_id, pairs.following_id
from (
  select requester_id as follower_id, addressee_id as following_id
  from public.friendships
  where status in ('accepted', 'pending')
  union
  select addressee_id, requester_id
  from public.friendships
  where status = 'accepted'
) as pairs
join public.profiles a on a.id = pairs.follower_id
join public.profiles b on b.id = pairs.following_id
where pairs.follower_id <> pairs.following_id
on conflict do nothing;

commit;
