-- AQ-10 co-GMs (docs/architecture/co-gms-20261130.md). Run once in the
-- Supabase SQL editor. Safe to re-run.
--
-- The campaign owner (campaigns.dm_id) can make members co-GMs. A co-GM runs
-- sessions: GM notes and Combat Tracker, homebrew, campaign name, notes and
-- settings, gifts, unassigning characters and removing players. Only the
-- owner deletes or hands over the campaign, replaces the invite code,
-- promotes or demotes co-GMs and removes a co-GM.

begin;

-- 1. A third member role ----------------------------------------------------
alter table public.campaign_members drop constraint if exists campaign_members_role_check;
alter table public.campaign_members add constraint campaign_members_role_check
  check (role = any (array['dm'::text, 'co_gm'::text, 'player'::text]));

-- 2. Owner or co-GM. private.is_campaign_dm stays owner-only. -------------
create or replace function private.is_campaign_gm(p_campaign uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and (
    exists (select 1 from public.campaigns c where c.id = p_campaign and c.dm_id = (select auth.uid()))
    or exists (select 1 from public.campaign_members m
               where m.campaign_id = p_campaign and m.user_id = (select auth.uid()) and m.role = 'co_gm'));
$$;
revoke all on function private.is_campaign_gm(uuid) from public, anon, authenticated;
grant execute on function private.is_campaign_gm(uuid) to authenticated;

-- 3. Only the owner changes the owner or the invite code, even though a
--    co-GM may now update the campaign row. The SQL editor (no signed-in
--    user) is not limited.
create or replace function private.campaigns_guard_owner_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null
     and (new.dm_id is distinct from old.dm_id or new.invite_code is distinct from old.invite_code)
     and old.dm_id is distinct from (select auth.uid()) then
    raise exception 'Only the campaign owner can change ownership or the invite code';
  end if;
  return new;
end;
$$;
drop trigger if exists campaigns_guard_owner_columns on public.campaigns;
create trigger campaigns_guard_owner_columns before update on public.campaigns
  for each row execute function private.campaigns_guard_owner_columns();

-- 4. Policies that now let co-GMs in ----------------------------------------
drop policy if exists campaign_gm_state_dm_all on public.campaign_gm_state;
create policy campaign_gm_state_dm_all on public.campaign_gm_state
  for all to authenticated
  using (private.is_campaign_gm(campaign_id))
  with check (private.is_campaign_gm(campaign_id));

drop policy if exists campaign_custom_content_insert_dm on public.campaign_custom_content;
drop policy if exists campaign_custom_content_update_dm on public.campaign_custom_content;
drop policy if exists campaign_custom_content_delete_dm on public.campaign_custom_content;
create policy campaign_custom_content_insert_dm on public.campaign_custom_content
  for insert to authenticated with check (private.is_campaign_gm(campaign_id));
create policy campaign_custom_content_update_dm on public.campaign_custom_content
  for update to authenticated using (private.is_campaign_gm(campaign_id)) with check (private.is_campaign_gm(campaign_id));
create policy campaign_custom_content_delete_dm on public.campaign_custom_content
  for delete to authenticated using (private.is_campaign_gm(campaign_id));

drop policy if exists campaigns_update_dm on public.campaigns;
create policy campaigns_update_dm on public.campaigns
  for update to authenticated using (private.is_campaign_gm(id)) with check (private.is_campaign_gm(id));

-- campaigns delete, campaign_members delete/insert and characters policies
-- are unchanged: owner-only or self-only. There is still no UPDATE policy on
-- campaign_members; roles change only through dm_set_member_role.

-- 5. RPCs -------------------------------------------------------------------
create or replace function public.dm_set_member_role(p_campaign uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.campaigns c where c.id = p_campaign and c.dm_id = auth.uid())
    then raise exception 'Only the campaign owner can change GM roles'; end if;
  if p_user = auth.uid() then raise exception 'The owner cannot change their own role; hand over the campaign first'; end if;
  if p_role is null or p_role not in ('co_gm', 'player') then raise exception 'Invalid role'; end if;
  update public.campaign_members set role = p_role where campaign_id = p_campaign and user_id = p_user;
  if not found then raise exception 'Member not found in campaign'; end if;
end;
$$;
revoke all on function public.dm_set_member_role(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.dm_set_member_role(uuid, uuid, text) to authenticated;

create or replace function public.dm_update_character_inventory(p_char uuid, p_inventory jsonb, p_revision bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_rev bigint;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_inventory is null or jsonb_typeof(p_inventory) <> 'array' then raise exception 'Inventory must be a list'; end if;
  if not exists (
    select 1 from public.characters ch
    where ch.id = p_char and ch.campaign_id is not null and private.is_campaign_gm(ch.campaign_id)
  ) then raise exception 'not the DM of this characters campaign'; end if;
  update public.characters set state = jsonb_set(state, '{inventory}', p_inventory)
    where id = p_char and (p_revision is null or revision = p_revision)
    returning revision into v_rev;
  if v_rev is null then raise exception 'conflict: character changed since it was opened' using errcode = '40001'; end if;
  return v_rev;
end;
$$;
revoke all on function public.dm_update_character_inventory(uuid, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.dm_update_character_inventory(uuid, jsonb, bigint) to authenticated;

-- The old two-argument form, still used by cached app versions.
create or replace function public.dm_update_character_inventory(p_char uuid, p_inventory jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_inventory is null or jsonb_typeof(p_inventory) <> 'array' then raise exception 'Inventory must be a list'; end if;
  if not exists (
    select 1 from public.characters ch
    where ch.id = p_char and ch.campaign_id is not null and private.is_campaign_gm(ch.campaign_id)
  ) then raise exception 'not the DM of this characters campaign'; end if;
  update public.characters set state = jsonb_set(state, '{inventory}', p_inventory) where id = p_char;
end;
$$;
revoke all on function public.dm_update_character_inventory(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.dm_update_character_inventory(uuid, jsonb) to authenticated;

create or replace function public.dm_unassign_character(p_char uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from public.characters ch
    where ch.id = p_char and ch.campaign_id is not null and private.is_campaign_gm(ch.campaign_id)
  ) then raise exception 'not the DM of this characters campaign'; end if;
  update public.characters set campaign_id = null where id = p_char;
end;
$$;
revoke all on function public.dm_unassign_character(uuid) from public, anon, authenticated;
grant execute on function public.dm_unassign_character(uuid) to authenticated;

-- A co-GM removes players; only the owner removes a co-GM. Characters are
-- unassigned, never deleted (C8-LIFE11).
create or replace function public.dm_remove_member(p_campaign uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_role text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not private.is_campaign_gm(p_campaign) then raise exception 'Only the GM can remove members'; end if;
  if p_user = auth.uid() then raise exception 'The GM cannot remove themselves; hand over the GM role first'; end if;
  select c.dm_id into v_owner from public.campaigns c where c.id = p_campaign;
  select m.role into v_role from public.campaign_members m where m.campaign_id = p_campaign and m.user_id = p_user;
  if v_owner is distinct from auth.uid() and (p_user = v_owner or v_role in ('dm', 'co_gm')) then
    raise exception 'Only the campaign owner can remove a GM';
  end if;
  delete from public.campaign_members where campaign_id = p_campaign and user_id = p_user;
  update public.characters set campaign_id = null where campaign_id = p_campaign and owner_id = p_user;
end;
$$;
revoke all on function public.dm_remove_member(uuid, uuid) from public, anon, authenticated;
grant execute on function public.dm_remove_member(uuid, uuid) to authenticated;

-- rotate_campaign_invite and dm_transfer_campaign stay owner-only, unchanged.

commit;

notify pgrst, 'reload schema';
