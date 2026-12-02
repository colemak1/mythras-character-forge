-- AQ-13 Built-in campaign messaging (docs/architecture/messaging-20261201.md).
-- Run once in the Supabase SQL editor. Safe to re-run.
--
-- 1:1 messages and named group chats inside a campaign. Strict member-only
-- privacy (owner, 2026-12-01): only the people in a conversation can read or
-- write it. There is NO GM override: the campaign owner and co-GMs cannot
-- read a conversation they are not in. New messages reach members through
-- Supabase Realtime; Realtime applies the same SELECT policy.
--
-- Conversations, members and group changes are made only through the
-- SECURITY DEFINER RPCs below, which check that every person added belongs
-- to the campaign. Messages are never edited or deleted from the site.

begin;

-- 1. Tables -------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  is_group boolean not null default false,
  name text not null default '',
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_name_check check (
    char_length(name) <= 80 and (not is_group or char_length(btrim(name)) >= 1))
);
create index if not exists conversations_campaign_idx on public.conversations (campaign_id, updated_at desc);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members (user_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_created_idx on public.messages (conversation_id, created_at desc);

-- 2. Helpers -------------------------------------------------------------------
create or replace function private.is_conversation_member(p_conv uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation_members
                 where conversation_id = p_conv and user_id = (select auth.uid()));
$$;
revoke all on function private.is_conversation_member(uuid) from public, anon, authenticated;
grant execute on function private.is_conversation_member(uuid) to authenticated;

-- Is this user in the campaign (any role, or its owner)?
create or replace function private.is_campaign_person(p_campaign uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user is not null and (
    exists (select 1 from public.campaign_members m where m.campaign_id = p_campaign and m.user_id = p_user)
    or exists (select 1 from public.campaigns c where c.id = p_campaign and c.dm_id = p_user));
$$;
revoke all on function private.is_campaign_person(uuid, uuid) from public, anon, authenticated;

-- 3. Privileges and strict RLS (no GM override) ------------------------------------
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
revoke all on public.conversations from public, anon, authenticated;
revoke all on public.conversation_members from public, anon, authenticated;
revoke all on public.messages from public, anon, authenticated;
grant select on public.conversations to authenticated;
grant update (name) on public.conversations to authenticated;
grant select on public.conversation_members to authenticated;
grant update (last_read_at) on public.conversation_members to authenticated;
grant select on public.messages to authenticated;
grant insert (conversation_id, sender_id, body) on public.messages to authenticated;

drop policy if exists conversations_select_member on public.conversations;
create policy conversations_select_member on public.conversations
  for select to authenticated using (private.is_conversation_member(id));
drop policy if exists conversations_update_group_name on public.conversations;
create policy conversations_update_group_name on public.conversations
  for update to authenticated
  using (is_group and private.is_conversation_member(id))
  with check (is_group and private.is_conversation_member(id));

drop policy if exists conversation_members_select_member on public.conversation_members;
create policy conversation_members_select_member on public.conversation_members
  for select to authenticated using (private.is_conversation_member(conversation_id));
drop policy if exists conversation_members_update_own_read on public.conversation_members;
create policy conversation_members_update_own_read on public.conversation_members
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists messages_select_member on public.messages;
create policy messages_select_member on public.messages
  for select to authenticated using (private.is_conversation_member(conversation_id));
drop policy if exists messages_insert_member on public.messages;
create policy messages_insert_member on public.messages
  for insert to authenticated
  with check (sender_id = (select auth.uid()) and private.is_conversation_member(conversation_id));

-- 4. Triggers -------------------------------------------------------------------------
-- A new message moves its conversation to the top of the list.
create or replace function private.messages_touch_conversation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set updated_at = new.created_at where id = new.conversation_id;
  return new;
end;
$$;
revoke all on function private.messages_touch_conversation() from public, anon, authenticated;
drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation after insert on public.messages
  for each row execute function private.messages_touch_conversation();

-- Someone who leaves (or is removed from) a campaign leaves its conversations too.
create or replace function private.campaign_members_leave_conversations()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.campaigns c where c.id = old.campaign_id and c.dm_id = old.user_id) then
    delete from public.conversation_members cm
      using public.conversations c
      where cm.conversation_id = c.id and c.campaign_id = old.campaign_id and cm.user_id = old.user_id;
  end if;
  return old;
end;
$$;
revoke all on function private.campaign_members_leave_conversations() from public, anon, authenticated;
drop trigger if exists campaign_members_leave_conversations on public.campaign_members;
create trigger campaign_members_leave_conversations after delete on public.campaign_members
  for each row execute function private.campaign_members_leave_conversations();

-- 5. RPCs ---------------------------------------------------------------------------
-- A 1:1 conversation with another person in the campaign. Returns the
-- existing one if the two already have one.
create or replace function public.create_dm_conversation(p_campaign uuid, p_user uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_id uuid;
begin
  if v_me is null then raise exception 'Authentication required'; end if;
  if not private.is_campaign_person(p_campaign, v_me) then raise exception 'Not a member of this campaign'; end if;
  if p_user is null or p_user = v_me then raise exception 'Choose someone else to message'; end if;
  if not private.is_campaign_person(p_campaign, p_user) then raise exception 'That person is not in this campaign'; end if;
  select c.id into v_id from public.conversations c
    where c.campaign_id = p_campaign and not c.is_group
      and exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.user_id = v_me)
      and exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.user_id = p_user)
      and (select count(*) from public.conversation_members m where m.conversation_id = c.id) = 2
    order by c.created_at limit 1;
  if v_id is not null then return v_id; end if;
  insert into public.conversations (campaign_id, is_group, name, created_by)
    values (p_campaign, false, '', v_me) returning id into v_id;
  insert into public.conversation_members (conversation_id, user_id) values (v_id, v_me), (v_id, p_user);
  return v_id;
end;
$$;
revoke all on function public.create_dm_conversation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.create_dm_conversation(uuid, uuid) to authenticated;

-- A named group chat. The creator is always a member.
create or replace function public.create_group_conversation(p_campaign uuid, p_name text, p_members uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_id uuid; v_name text := btrim(coalesce(p_name, '')); v_user uuid; v_n int := 0;
begin
  if v_me is null then raise exception 'Authentication required'; end if;
  if not private.is_campaign_person(p_campaign, v_me) then raise exception 'Not a member of this campaign'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 80 then raise exception 'A group needs a name of up to 80 characters'; end if;
  if p_members is null or coalesce(array_length(p_members, 1), 0) > 50 then raise exception 'Choose who is in the group'; end if;
  foreach v_user in array p_members loop
    if v_user is null or not private.is_campaign_person(p_campaign, v_user) then
      raise exception 'Everyone in a group must be in this campaign';
    end if;
    if v_user <> v_me then v_n := v_n + 1; end if;
  end loop;
  if v_n < 1 then raise exception 'Choose at least one other person'; end if;
  insert into public.conversations (campaign_id, is_group, name, created_by)
    values (p_campaign, true, v_name, v_me) returning id into v_id;
  insert into public.conversation_members (conversation_id, user_id)
    select v_id, u from (select distinct unnest(p_members || v_me) as u) s;
  return v_id;
end;
$$;
revoke all on function public.create_group_conversation(uuid, text, uuid[]) from public, anon, authenticated;
grant execute on function public.create_group_conversation(uuid, text, uuid[]) to authenticated;

-- Add or remove someone in a group chat you are in. Removing yourself leaves
-- the group; the last person to leave deletes it.
create or replace function public.manage_group_member(p_conv uuid, p_user uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_conv public.conversations%rowtype;
begin
  if v_me is null then raise exception 'Authentication required'; end if;
  select * into v_conv from public.conversations where id = p_conv;
  if not found or not exists (select 1 from public.conversation_members m where m.conversation_id = p_conv and m.user_id = v_me)
    then raise exception 'Conversation not found'; end if;
  if not v_conv.is_group then raise exception 'Only group chats change members'; end if;
  if p_action = 'add' then
    if not private.is_campaign_person(v_conv.campaign_id, p_user) then
      raise exception 'That person is not in this campaign';
    end if;
    insert into public.conversation_members (conversation_id, user_id) values (p_conv, p_user) on conflict do nothing;
  elsif p_action = 'remove' then
    delete from public.conversation_members where conversation_id = p_conv and user_id = p_user;
    if not exists (select 1 from public.conversation_members where conversation_id = p_conv) then
      delete from public.conversations where id = p_conv;
    end if;
  else
    raise exception 'Invalid action';
  end if;
end;
$$;
revoke all on function public.manage_group_member(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.manage_group_member(uuid, uuid, text) to authenticated;

-- Mark a conversation read up to the server's now (not the device clock).
-- Runs as the caller, so the own-row UPDATE policy applies.
create or replace function public.mark_conversation_read(p_conv uuid)
returns void language sql security invoker set search_path = '' as $$
  update public.conversation_members set last_read_at = now()
    where conversation_id = p_conv and user_id = (select auth.uid());
$$;
revoke all on function public.mark_conversation_read(uuid) from public, anon, authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- Unread counts for my conversations in one campaign: messages from others
-- since I last read. Runs as the caller, so RLS applies.
create or replace function public.campaign_unread_counts(p_campaign uuid)
returns table (conversation_id uuid, unread integer) language sql stable security invoker set search_path = '' as $$
  select m.conversation_id, count(msg.id)::integer
    from public.conversation_members m
    join public.conversations c on c.id = m.conversation_id
    left join public.messages msg on msg.conversation_id = m.conversation_id
      and msg.created_at > m.last_read_at and msg.sender_id <> m.user_id
    where m.user_id = (select auth.uid()) and c.campaign_id = p_campaign
    group by m.conversation_id;
$$;
revoke all on function public.campaign_unread_counts(uuid) from public, anon, authenticated;
grant execute on function public.campaign_unread_counts(uuid) to authenticated;

-- 6. Realtime ------------------------------------------------------------------------
-- Only messages: Realtime checks the SELECT policy for each INSERT, so only
-- members receive them. New conversations, renames and member changes are
-- picked up when the list is fetched again (on a message from an unknown
-- conversation, on reconnect, on returning to the tab, and every minute).
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; when undefined_object then null;
end $$;

commit;

notify pgrst, 'reload schema';
