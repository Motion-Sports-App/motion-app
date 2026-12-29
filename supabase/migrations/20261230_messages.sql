-- One-to-one direct messages. Run once in the Supabase SQL editor.

begin;

create table if not exists public.messages (
  id           bigint generated always as identity primary key,
  sender_id    uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body         text not null check (char_length(btrim(body)) > 0 and char_length(body) <= 2000),
  created_at   timestamptz not null default now(),
  read_at      timestamptz,
  constraint messages_not_self check (sender_id <> recipient_id)
);

create index if not exists messages_sender_idx
  on public.messages (sender_id, recipient_id, id desc);
create index if not exists messages_recipient_idx
  on public.messages (recipient_id, sender_id, id desc);
create index if not exists messages_unread_idx
  on public.messages (recipient_id) where read_at is null;

alter table public.messages enable row level security;

-- Supabase grants everything on new tables by default. Narrow that so message
-- text, sender and time can't be forged or edited; only read_at can change.
revoke all on public.messages from anon, authenticated;
grant select on public.messages to authenticated;
grant insert (sender_id, recipient_id, body) on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;

drop policy if exists "Only the two people can read a message" on public.messages;
create policy "Only the two people can read a message"
  on public.messages for select to authenticated
  using ((select auth.uid()) in (sender_id, recipient_id));

drop policy if exists "Users can send messages as themselves" on public.messages;
create policy "Users can send messages as themselves"
  on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()));

drop policy if exists "Recipients can mark messages read" on public.messages;
create policy "Recipients can mark messages read"
  on public.messages for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

-- The signed-in user's inbox: the latest message and unread count per person.
create or replace function public.my_conversations()
returns table (
  partner_id   uuid,
  sender_id    uuid,
  body         text,
  created_at   timestamptz,
  unread_count bigint
)
language sql stable security invoker set search_path = ''
as $$
  select distinct on (m.partner)
    m.partner, m.sender_id, m.body, m.created_at,
    count(*) filter (where m.recipient_id = auth.uid() and m.read_at is null)
      over (partition by m.partner)
  from (
    select msg.*,
      case when msg.sender_id = auth.uid() then msg.recipient_id else msg.sender_id end as partner
    from public.messages msg
    where msg.sender_id = auth.uid() or msg.recipient_id = auth.uid()
  ) m
  order by m.partner, m.id desc;
$$;

revoke all on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

-- Live delivery. The read policy above also applies to live updates.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

commit;
