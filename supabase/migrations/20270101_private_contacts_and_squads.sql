-- Keeps emails, phone numbers and bookings private, and adds LFG squads.
-- Run once in the Supabase SQL editor, AFTER the matching site update is live and
-- after 20261231_blocks_and_reports.sql. It is safe to run again.
--
-- It either applies completely or changes nothing.

begin;

-- SAFETY CHECK ---------------------------------------------------------------
-- A policy on another table that reads one of these columns would start failing
-- for everyone once the column is locked, so stop here and name it instead.

do $$
declare
  found text;
begin
  select string_agg(format('"%s" on %s', p.polname, p.polrelid::regclass), ', ')
  into found
  from pg_policy p
  where exists (
    select 1
    from pg_depend d
    join pg_attribute a on a.attrelid = d.refobjid and a.attnum = d.refobjsubid
    where d.classid = 'pg_policy'::regclass
      and d.objid = p.oid
      and d.refclassid = 'pg_class'::regclass
      and d.refobjid <> p.polrelid
      and (d.refobjid::regclass::text, a.attname::text) in (
        ('profiles', 'email'), ('profiles', 'phone'),
        ('coaches', 'email'), ('coaches', 'contact_email'),
        ('coach_venue_affiliations', 'coach_email'),
        ('public.profiles', 'email'), ('public.profiles', 'phone'),
        ('public.coaches', 'email'), ('public.coaches', 'contact_email'),
        ('public.coach_venue_affiliations', 'coach_email')
      )
  );
  if found is not null then
    raise exception 'Nothing was changed. These policies read a private column and need updating first: %', found;
  end if;
end $$;

-- WHO IS ASKING --------------------------------------------------------------

-- Unconfirmed addresses don't count, or anyone could claim someone else's.
create or replace function public.my_verified_email()
returns text
language sql stable security definer set search_path = ''
as $$
  select lower(email) from auth.users
  where id = auth.uid() and email_confirmed_at is not null;
$$;

create or replace function public.my_venue_ids()
returns setof text
language sql stable security definer set search_path = ''
as $$
  select id::text from public.venues where owner_id::text = auth.uid()::text;
$$;

revoke all on function public.my_verified_email() from public, anon;
revoke all on function public.my_venue_ids() from public, anon;
grant execute on function public.my_verified_email() to authenticated;
grant execute on function public.my_venue_ids() to authenticated;

-- EMAILS AND PHONE NUMBERS ---------------------------------------------------
-- Everyone can still read every other column. A column added to these tables
-- later stays private until it is granted in the same way.

do $$
declare
  target record;
  columns text;
begin
  for target in
    select * from (values
      ('profiles', array['email', 'phone']),
      ('coaches', array['email', 'contact_email']),
      ('coach_venue_affiliations', array['coach_email'])
    ) as t(name, private)
  loop
    select string_agg(quote_ident(column_name), ', ')
    into columns
    from information_schema.columns
    where table_schema = 'public'
      and table_name = target.name
      and column_name <> all (target.private);

    execute format('revoke select on public.%I from public, anon, authenticated', target.name);
    execute format('grant select (%s) on public.%I to anon, authenticated', columns, target.name);
  end loop;
end $$;

-- The signed-in user's own email and phone.
create or replace function public.my_contact()
returns table (email text, phone text)
language sql stable security definer set search_path = ''
as $$
  select p.email::text, p.phone::text from public.profiles p where p.id = auth.uid();
$$;

-- Coach emails, for Motion admins reviewing applications.
create or replace function public.coach_emails()
returns table (affiliation_id text, email text)
language sql stable security definer set search_path = ''
as $$
  select a.id::text, a.coach_email::text
  from public.coach_venue_affiliations a
  where public.is_motion_admin();
$$;

revoke all on function public.my_contact() from public, anon;
revoke all on function public.coach_emails() from public, anon;
grant execute on function public.my_contact() to authenticated;
grant execute on function public.coach_emails() to authenticated;

-- A venue can no longer read a coach's email to copy it into an invite, so the
-- database fills it in from the coach's own application.
create or replace function public.fill_coach_email()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(new.coach_email, '') = '' and new.coach_user_id is not null then
    new.coach_email := coalesce((
      select a.coach_email from public.coach_venue_affiliations a
      where a.coach_user_id = new.coach_user_id and a.venue_id is null
      limit 1
    ), '');
  end if;
  return new;
end;
$$;

drop trigger if exists fill_coach_email on public.coach_venue_affiliations;
create trigger fill_coach_email
  before insert on public.coach_venue_affiliations
  for each row execute function public.fill_coach_email();

-- BOOKINGS -------------------------------------------------------------------

-- Creating a booking checks for clashes, so it must still see every booking once
-- visitors can't. Without this, courts could be booked twice.
do $$
declare
  fn regprocedure;
begin
  for fn in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'create_court_booking'
      and not p.prosecdef
  loop
    execute format('alter function %s security definer', fn);
    execute format('alter function %s set search_path = public, extensions, pg_temp', fn);
  end loop;
end $$;

-- If row security was off, switching it on would also block writes. Keep those
-- as they were; the limits below still apply.
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.bookings'::regclass) then
    create policy "Bookings can be created" on public.bookings
      for insert to anon, authenticated with check (true);
    create policy "Bookings can be changed" on public.bookings
      for update to authenticated using (true) with check (true);
    create policy "Bookings can be deleted" on public.bookings
      for delete to authenticated using (true);
    alter table public.bookings enable row level security;
  end if;
end $$;

-- "Restrictive" policies narrow whatever other policies allow, so an older
-- "anyone can read bookings" policy no longer has that effect.
do $$
declare
  command text;
  mine constant text := $cond$(
    user_id::text = (select auth.uid())::text
    or lower(customer_email) = (select public.my_verified_email())
    or venue_id::text in (select public.my_venue_ids())
    or (select public.is_motion_admin())
  )$cond$;
begin
  drop policy if exists "Customers, venues and admins read bookings" on public.bookings;
  execute 'create policy "Customers, venues and admins read bookings" on public.bookings
    for select to authenticated using ' || mine;

  foreach command in array array['select', 'update', 'delete'] loop
    execute format('drop policy if exists %I on public.bookings', 'Limit ' || command || ' to own bookings');
    execute format('create policy %I on public.bookings as restrictive for %s to authenticated using %s',
      'Limit ' || command || ' to own bookings', command, mine);
    execute format('drop policy if exists %I on public.bookings', 'No visitor ' || command);
    execute format('create policy %I on public.bookings as restrictive for %s to anon using (false)',
      'No visitor ' || command, command);
  end loop;
end $$;

-- What is taken on a day, without saying by whom.
create or replace function public.booked_slots(p_date date, p_venue_id text default null)
returns table (venue_id text, booking_time text, time_slot text, court_count integer)
language sql stable security definer set search_path = ''
as $$
  select b.venue_id::text, b.booking_time::text, b.time_slot::text, b.court_count::integer
  from public.bookings b
  where b.booking_date::text = p_date::text
    and (p_venue_id is null or b.venue_id::text = p_venue_id)
    and b.status::text not ilike 'cancelled';
$$;

revoke all on function public.booked_slots(date, text) from public;
grant execute on function public.booked_slots(date, text) to anon, authenticated;

-- LFG SQUADS -----------------------------------------------------------------

create table if not exists public.player_invites (
  id              uuid primary key default gen_random_uuid(),
  host_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  host_name       text not null check (char_length(host_name) between 1 and 120),
  host_avatar     text,
  sport           text not null check (char_length(sport) <= 40),
  skill_level     text not null default 'All Levels' check (char_length(skill_level) <= 40),
  venue_name      text not null check (char_length(venue_name) <= 200),
  date            date,
  time_slot       text not null default '' check (char_length(time_slot) <= 60),
  spots_total     integer not null default 4 check (spots_total between 2 and 50),
  -- The host counts as the first player
  joined_user_ids uuid[] not null default array[auth.uid()],
  spots_taken     integer generated always as (cardinality(joined_user_ids)) stored,
  notes           text not null default '' check (char_length(notes) <= 1000),
  created_at      timestamptz not null default now()
);

create index if not exists player_invites_created_idx
  on public.player_invites (created_at desc);

alter table public.player_invites enable row level security;
revoke all on public.player_invites from anon, authenticated;
grant select, delete on public.player_invites to authenticated;
grant insert (host_id, host_name, host_avatar, sport, skill_level, venue_name, date,
  time_slot, spots_total, notes) on public.player_invites to authenticated;

drop policy if exists "Players see squads" on public.player_invites;
create policy "Players see squads"
  on public.player_invites for select to authenticated
  using (not public.blocked_with(host_id));

drop policy if exists "Players host as themselves" on public.player_invites;
create policy "Players host as themselves"
  on public.player_invites for insert to authenticated
  with check (host_id = (select auth.uid()));

drop policy if exists "Hosts can remove their squads" on public.player_invites;
create policy "Hosts can remove their squads"
  on public.player_invites for delete to authenticated
  using (host_id = (select auth.uid()));

-- Join or leave as the signed-in user. Locking the squad means two people can't
-- both take the last spot.
create or replace function public.set_squad_membership(p_squad_id uuid, p_join boolean)
returns uuid[]
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  squad public.player_invites;
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;
  select * into squad from public.player_invites where id = p_squad_id for update;
  if squad.id is null or public.blocked_with(squad.host_id) then
    raise exception 'This squad is no longer available.';
  end if;
  if squad.host_id = me or (me = any (squad.joined_user_ids)) = p_join then
    return squad.joined_user_ids; -- nothing to change
  end if;
  if p_join and squad.spots_taken >= squad.spots_total then
    raise exception 'This squad is full.';
  end if;

  update public.player_invites
  set joined_user_ids = case
    when p_join then array_append(joined_user_ids, me)
    else array_remove(joined_user_ids, me)
  end
  where id = p_squad_id
  returning joined_user_ids into squad.joined_user_ids;
  return squad.joined_user_ids;
end;
$$;

revoke all on function public.set_squad_membership(uuid, boolean) from public, anon;
grant execute on function public.set_squad_membership(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';

commit;

-- RESULT ---------------------------------------------------------------------
-- Existing functions and views that may need a second look. One row saying
-- "All good" means there are none.
with review as (
  select 'Function may read a private column: ' || p.oid::regprocedure::text as result
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and not p.prosecdef
    and p.prosrc ~* '(email|phone|bookings)'
  union all
  select 'View may show private details: ' || c.oid::regclass::text
  from pg_class c
  where c.relnamespace = 'public'::regnamespace
    and c.relkind in ('v', 'm')
    and pg_get_viewdef(c.oid) ~* '(email|phone)'
)
select result from review
union all
select 'All good' where not exists (select 1 from review);
