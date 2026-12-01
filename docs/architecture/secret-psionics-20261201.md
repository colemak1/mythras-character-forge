# Secret Psionics Unlock & Dreamlike UI — Architecture Notes (2026-12-01)

## Owner Decisions (2026-12-01)
- **Dreamlike animated UI:** Claude designs the dreamlike animated UI (drifting violet/pink/teal light, slow hue shift, twinkling stars, ripples, floating glowing particles, respecting `prefers-reduced-motion`).
- **Visibility & Privacy:** Unlock & Psionics on a character sheet are visible to the character's owner AND their campaign's owner GM / co-GMs (`private.is_campaign_gm`), and strictly hidden from every other player (both in UI and at the Supabase API/RLS layer).
- **Secret Hygiene:** **Never store plaintext phrase in client JS, repo, docs, commits, or test fixtures.**

## Schema & RLS (`supabase/migrations/<timestamp>_secret_psionics.sql`)

### `public.secret_unlock_keys`
- Columns: `(feature_key text primary key, salt text not null, phrase_hash text not null)`
- RLS enabled, `revoke all from anon, authenticated`.
- Owner/Work inserts the `'psionics'` row in Supabase SQL Editor using a salted SHA-256 hash:
  `encode(digest(salt || lower(trim(phrase)), 'sha256'), 'hex')` via `pgcrypto`.

### `public.user_secret_unlocks`
- Columns: `(user_id uuid not null references auth.users(id) on delete cascade, feature_key text not null, unlocked_at timestamptz not null default now(), primary key (user_id, feature_key))`
- RLS enabled:
  - `SELECT` allowed only when `user_id = (select auth.uid())` OR caller satisfies `private.is_campaign_gm(m.campaign_id)` for a campaign where `m.user_id = user_secret_unlocks.user_id`.
  - No direct `INSERT`/`UPDATE`/`DELETE` from client roles.

### `public.character_secret_data`
- Columns: `(character_id uuid primary key references public.characters(id) on delete cascade, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now())`
- Holds Psionics career/skill/power state **outside** `public.characters.state` so `characters_select_campaign_member` never leaks it to other players!
- RLS:
  - `SELECT` for character owner (`c.owner_id = (select auth.uid())`) OR campaign GM/co-GM (`c.campaign_id is not null and private.is_campaign_gm(c.campaign_id)`).
  - `INSERT`/`UPDATE`/`DELETE` for character owner ONLY when `exists (select 1 from public.user_secret_unlocks u where u.user_id = (select auth.uid()) and u.feature_key = 'psionics')`.

### `public.check_secret_unlock(p_phrase text) returns boolean`
- `SECURITY DEFINER set search_path = public, extensions`
- Requires `auth.uid() is not null`.
- Hashes `lower(trim(p_phrase))` with stored salt for `'psionics'`, compares against `phrase_hash` (returning `false` with no hint if wrong or unconfigured).
- On match, inserts `(auth.uid(), 'psionics')` into `user_secret_unlocks` `on conflict do nothing` and returns `true`.

## Client Behavior
- On typing into the `"Other"` homeland box (debounced / on blur), call `check_secret_unlock(text)` when signed in.
- On `true`, unlock Psionics in custom career creation and activate the dreamlike background for that user only (never when a GM or other player views the sheet).
- On character sheet / Play Mode, fetch `character_secret_data` (returns row only for owner or campaign GM/co-GM; empty for other players).
- Never persist the raw secret phrase into `S.concept.homeland` if it matched (clear or replace with a neutral placeholder/custom value so other players reading `characters.state.concept.homeland` never see the secret phrase!).

## Tests (`tests/db/permissions.cjs`)
- Seed a dummy test-only hash (e.g. `'test-only-dummy'`) inside the PGlite test.
- Verify `secret_unlock_keys` is unreadable by `anon`/`authenticated`.
- Verify wrong phrase returns `false`; right phrase unlocks for `B`.
- Verify `B` can write/read `character_secret_data` for `B1`.
- Verify owner GM `A` and co-GM can `SELECT` `B1`'s `character_secret_data` and `user_secret_unlocks` (not mutate).
- Verify party player `C` and outsider `D` get 0 rows from both tables.
- Verify `C` cannot insert `character_secret_data` without unlocking first.
