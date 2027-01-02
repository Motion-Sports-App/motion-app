-- Players ask to cancel, and the venue approves or declines.
-- Run once in the Supabase SQL editor, BEFORE the matching site update goes live and
-- after 20270101_private_contacts_and_squads.sql. It is safe to run again.
--
-- It either applies completely or changes nothing.

begin;

create table if not exists public.cancellation_requests (
  id uuid primary key default gen_random_uuid(),
  -- closed: the booking changed in a way that left nothing to cancel
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'declined', 'withdrawn', 'closed')),
  -- The same for every hour of one checkout
  checkout_key text not null,
  -- [{"code": "BK-123ABC", "count": 1}]: how many courts to cancel in each hour
  items jsonb not null,
  venue_id text not null,
  customer_email text not null,
  booking_date date not null,
  language text not null default 'en',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);

-- One open request per checkout, even if the button is pressed twice
create unique index if not exists cancellation_requests_one_pending
  on public.cancellation_requests (checkout_key) where status = 'pending';
create index if not exists cancellation_requests_venue
  on public.cancellation_requests (venue_id, status);
create index if not exists cancellation_requests_customer
  on public.cancellation_requests (customer_email, created_at);

-- Only the site's server uses this table, after checking who is asking
alter table public.cancellation_requests enable row level security;
revoke all on public.cancellation_requests from public, anon, authenticated;
grant all on public.cancellation_requests to service_role;

-- Players could still cancel their own bookings directly. Now only the venue's owner
-- and Motion admins can change or delete a booking. Everyone keeps seeing their own.
do $$
declare
  command text;
begin
  foreach command in array array['update', 'delete'] loop
    execute format('drop policy if exists %I on public.bookings', 'Limit ' || command || ' to own bookings');
    execute format('drop policy if exists %I on public.bookings', 'Limit ' || command || ' to the venue');
    execute format(
      'create policy %I on public.bookings as restrictive for %s to authenticated using (
        venue_id::text in (select public.my_venue_ids())
        or (select public.is_motion_admin())
      )',
      'Limit ' || command || ' to the venue', command);
  end loop;
end $$;

commit;

-- Let the site see the new table right away
notify pgrst, 'reload schema';

select 'Done: cancellations now need the venue''s approval.' as result;
