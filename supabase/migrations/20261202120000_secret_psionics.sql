-- AQ-12 Secret psionics (docs/architecture/secret-psionics-20261201.md).
-- Run once in the Supabase SQL editor. Safe to re-run.
--
-- A player who types the secret phrase into the Homeland "Other" box unlocks
-- Psionics for their account. The phrase is never stored anywhere readable:
-- only a salted SHA-256 of it, in a table no site role can read. Psionics on a
-- character live in character_secret_data, outside characters.state, so the
-- other players in a campaign (who can read characters.state) never see them.
-- The character's owner and the campaign's GMs (owner and co-GMs) can.
--
-- Setting the phrase (owner or Work, SQL editor only; the phrase itself is never
-- written to the repository, docs or chat):
--   select private.set_secret_unlock_phrase('psionics', '<the phrase>');
-- Letter case, spaces at the ends and repeated spaces do not matter.

begin;

-- 1. The stored hash. Unreadable from the site. ----------------------------
create table if not exists public.secret_unlock_keys (
  feature_key text primary key,
  salt text not null check (char_length(salt) >= 16),
  phrase_hash text not null check (phrase_hash ~ '^[0-9a-f]{64}$')
);
alter table public.secret_unlock_keys enable row level security;
revoke all on public.secret_unlock_keys from public, anon, authenticated;

create or replace function private.secret_phrase_norm(p text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(lower(btrim(coalesce(p, ''))), '\s+', ' ', 'g');
$$;
revoke all on function private.secret_phrase_norm(text) from public, anon, authenticated;

create or replace function private.secret_phrase_hash(p_salt text, p_phrase text)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p_salt || private.secret_phrase_norm(p_phrase), 'UTF8')), 'hex');
$$;
revoke all on function private.secret_phrase_hash(text, text) from public, anon, authenticated;

-- SQL editor only: sets (or replaces) a feature's phrase with a fresh salt.
create or replace function private.set_secret_unlock_phrase(p_feature text, p_phrase text)
returns void language plpgsql set search_path = '' as $$
declare v_salt text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if char_length(private.secret_phrase_norm(p_phrase)) < 4 then raise exception 'Phrase too short'; end if;
  insert into public.secret_unlock_keys(feature_key, salt, phrase_hash)
  values (p_feature, v_salt, private.secret_phrase_hash(v_salt, p_phrase))
  on conflict (feature_key) do update set salt = excluded.salt, phrase_hash = excluded.phrase_hash;
end;
$$;
revoke all on function private.set_secret_unlock_phrase(text, text) from public, anon, authenticated;

-- 2. Who has unlocked what. --------------------------------------------------
create table if not exists public.user_secret_unlocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  feature_key text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, feature_key)
);
alter table public.user_secret_unlocks enable row level security;
revoke all on public.user_secret_unlocks from public, anon, authenticated;
grant select on public.user_secret_unlocks to authenticated;

-- Yourself, or a player in a campaign you GM (owner or co-GM).
drop policy if exists user_secret_unlocks_select on public.user_secret_unlocks;
create policy user_secret_unlocks_select on public.user_secret_unlocks
  for select to authenticated
  using (user_id = (select auth.uid())
    or exists (select 1 from public.campaign_members m
               where m.user_id = user_secret_unlocks.user_id and private.is_campaign_gm(m.campaign_id)));

-- Failed guesses, so the phrase cannot be guessed by brute force. Unreadable.
create table if not exists public.secret_unlock_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  tried_at timestamptz not null default now()
);
create index if not exists secret_unlock_attempts_user_idx on public.secret_unlock_attempts (user_id, tried_at);
alter table public.secret_unlock_attempts enable row level security;
revoke all on public.secret_unlock_attempts from public, anon, authenticated;

-- 3. The check. True only for the right phrase; no hint otherwise. ------------
-- At most 30 wrong guesses an hour per account; past that every guess is false.
create or replace function public.check_secret_unlock(p_phrase text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_key public.secret_unlock_keys%rowtype;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_phrase is null or char_length(p_phrase) > 200 then return false; end if;
  delete from public.secret_unlock_attempts where user_id = v_uid and tried_at < now() - interval '1 day';
  if (select count(*) from public.secret_unlock_attempts
      where user_id = v_uid and tried_at > now() - interval '1 hour') >= 30 then
    return false;
  end if;
  select * into v_key from public.secret_unlock_keys where feature_key = 'psionics';
  if not found or private.secret_phrase_hash(v_key.salt, p_phrase) is distinct from v_key.phrase_hash then
    insert into public.secret_unlock_attempts(user_id) values (v_uid);
    return false;
  end if;
  insert into public.user_secret_unlocks(user_id, feature_key) values (v_uid, 'psionics')
    on conflict do nothing;
  return true;
end;
$$;
revoke all on function public.check_secret_unlock(text) from public, anon, authenticated;
grant execute on function public.check_secret_unlock(text) to authenticated;

-- 4. A character's psionics, outside characters.state. -----------------------
create table if not exists public.character_secret_data (
  character_id uuid primary key references public.characters(id) on delete cascade,
  data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 200000),
  updated_at timestamptz not null default now()
);
alter table public.character_secret_data enable row level security;
revoke all on public.character_secret_data from public, anon, authenticated;
grant select, insert, update, delete on public.character_secret_data to authenticated;

create or replace function private.character_secret_data_touch()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
drop trigger if exists character_secret_data_touch on public.character_secret_data;
create trigger character_secret_data_touch before insert or update on public.character_secret_data
  for each row execute function private.character_secret_data_touch();

-- Read: the character's owner, or a GM of the campaign it is in.
drop policy if exists character_secret_data_select on public.character_secret_data;
create policy character_secret_data_select on public.character_secret_data
  for select to authenticated
  using (exists (select 1 from public.characters c
                 where c.id = character_secret_data.character_id
                   and (c.owner_id = (select auth.uid())
                        or (c.campaign_id is not null and private.is_campaign_gm(c.campaign_id)))));

-- Write: only the owner, and only once they have unlocked Psionics.
drop policy if exists character_secret_data_insert on public.character_secret_data;
create policy character_secret_data_insert on public.character_secret_data
  for insert to authenticated
  with check (exists (select 1 from public.characters c
                      where c.id = character_secret_data.character_id and c.owner_id = (select auth.uid()))
    and exists (select 1 from public.user_secret_unlocks u
                where u.user_id = (select auth.uid()) and u.feature_key = 'psionics'));
drop policy if exists character_secret_data_update on public.character_secret_data;
create policy character_secret_data_update on public.character_secret_data
  for update to authenticated
  using (exists (select 1 from public.characters c
                 where c.id = character_secret_data.character_id and c.owner_id = (select auth.uid()))
    and exists (select 1 from public.user_secret_unlocks u
                where u.user_id = (select auth.uid()) and u.feature_key = 'psionics'))
  with check (exists (select 1 from public.characters c
                      where c.id = character_secret_data.character_id and c.owner_id = (select auth.uid())));
drop policy if exists character_secret_data_delete on public.character_secret_data;
create policy character_secret_data_delete on public.character_secret_data
  for delete to authenticated
  using (exists (select 1 from public.characters c
                 where c.id = character_secret_data.character_id and c.owner_id = (select auth.uid())));

commit;

notify pgrst, 'reload schema';
