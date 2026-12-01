# Built-In Campaign Messaging — Architecture Notes (2026-12-01)

## Owner Decisions (2026-12-01)
- **Strict member-only privacy:** Nobody outside a conversation—including the campaign owner GM and co-GMs—can read or send messages in it.
- **Realtime transport:** Use **Supabase Realtime (`postgres_changes`)** with reconnect/focus catch-up fetch (for <= 8 users, well within Supabase Free plan's 200 concurrent connections and 2M messages/month).

## Schema & RLS (`supabase/migrations/<timestamp>_campaign_messaging.sql`)

### `public.conversations`
- Columns: `(id uuid primary key default gen_random_uuid(), campaign_id uuid not null references public.campaigns(id) on delete cascade, is_group boolean not null default false, name text not null default '', created_by uuid not null references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now())`

### `public.conversation_members`
- Columns: `(conversation_id uuid not null references public.conversations(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, joined_at timestamptz not null default now(), last_read_at timestamptz not null default now(), primary key (conversation_id, user_id))`

### `public.messages`
- Columns: `(id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.conversations(id) on delete cascade, sender_id uuid not null references auth.users(id) on delete cascade, body text not null check (length(trim(body)) between 1 and 4000), created_at timestamptz not null default now())`
- Index: `(conversation_id, created_at desc)`

### Helper Function
- `private.is_conversation_member(p_conv uuid) returns boolean` (`stable security definer set search_path = ''`):
  checks `exists (select 1 from public.conversation_members where conversation_id = p_conv and user_id = (select auth.uid()))`.

### Strict RLS (NO GM override!)
- `conversations`:
  - `SELECT` only if `private.is_conversation_member(id)`.
  - `UPDATE` (name) only if `is_group = true and private.is_conversation_member(id)`.
- `conversation_members`:
  - `SELECT` only if `private.is_conversation_member(conversation_id)`.
  - `UPDATE` (own `last_read_at`) only if `user_id = (select auth.uid())`.
  - All creation and group member add/remove go through `SECURITY DEFINER` RPCs (`create_dm_conversation`, `create_group_conversation`, `manage_group_member`) that verify every added user belongs to `campaign_id` via `private.is_campaign_member` / `private.is_campaign_dm`.
- `messages`:
  - `SELECT` only if `private.is_conversation_member(conversation_id)`.
  - `INSERT` only if `sender_id = (select auth.uid()) and private.is_conversation_member(conversation_id)`.
  - No `UPDATE`/`DELETE`.

### Realtime Publication
- Add `public.messages` to `supabase_realtime` publication (RLS enforces delivery only to conversation members).

## Client & UX
- Accessible inside a campaign view (desktop + 390px).
- List of 1:1 DMs and named group chats with unread badge counts (`messages.created_at > conversation_members.last_read_at` and `sender_id <> auth.uid()`).
- New DM picker (campaign members), New Group Chat (name + multi-select members), add/remove members & rename on group chats.
- Mark read on opening a thread.

## Tests (`tests/db/permissions.cjs`)
- Verify 1:1 DM between players `B` and `C` in `RED` is readable/writable by `B` and `C`, while **campaign owner GM `A`**, co-GM, and outsider `D` get 0 rows on `conversations`, `conversation_members`, and `messages` and cannot insert messages.
- Verify group chat creation, renaming, adding/removing campaign members, rejecting outsiders (`D`) from being added to a `RED` chat, and `last_read_at` updates restricted to self.
