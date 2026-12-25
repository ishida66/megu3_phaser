-- ============================================================
-- Kawaii Pet MEGU! — Full Clean-Install Supabase Schema
-- ============================================================

-- Extensions
create extension if not exists pgcrypto with schema extensions;

-- ============================================================
-- 1. Core table: public.megu_saves
-- ============================================================

create table if not exists public.megu_saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  pet_name text not null default 'MEGU',
  hide_from_discovery boolean not null default false,
  role text not null default 'player' check (role in ('player', 'tester', 'admin')),
  save_data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_megu_saves_username
  on public.megu_saves (lower(username));

create index if not exists idx_megu_saves_discoverable
  on public.megu_saves (hide_from_discovery, updated_at desc);

-- Maintain updated_at automatically
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_megu_saves_updated_at on public.megu_saves;
create trigger trg_megu_saves_updated_at
  before update on public.megu_saves
  for each row execute function public.set_updated_at();

-- ============================================================
-- 2. Row Level Security (RLS)
-- ============================================================

alter table public.megu_saves enable row level security;

drop policy if exists "Users read own save" on public.megu_saves;
create policy "Users read own save"
  on public.megu_saves for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users insert own save" on public.megu_saves;
create policy "Users insert own save"
  on public.megu_saves for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update own save" on public.megu_saves;
create policy "Users update own save"
  on public.megu_saves for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================
-- 3. Role & Admin RPCs
-- ============================================================

-- Current user's role ('player' | 'tester' | 'admin')
drop function if exists public.get_my_megu_role();
create function public.get_my_megu_role()
returns text
language sql
security definer
set search_path = public
as $$
  select coalesce(
    (select s.role from public.megu_saves s where s.user_id = auth.uid() limit 1),
    'player'
  );
$$;

revoke all on function public.get_my_megu_role() from public, anon;
grant execute on function public.get_my_megu_role() to authenticated;

-- List accounts (admin only)
drop function if exists public.admin_list_megu_users();
create function public.admin_list_megu_users()
returns table (
  user_id uuid,
  username text,
  pet_name text,
  role text,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  if lower(coalesce(public.get_my_megu_role(), '')) <> 'admin' then
    raise exception 'Admin permission required.';
  end if;

  return query
    select
      s.user_id,
      s.username,
      s.pet_name,
      s.role,
      s.updated_at
    from public.megu_saves s
    order by lower(s.username) asc;
end;
$$;

revoke all on function public.admin_list_megu_users() from public, anon;
grant execute on function public.admin_list_megu_users() to authenticated;

-- Change account role (admin only)
drop function if exists public.admin_set_megu_user_role(text, text);
create function public.admin_set_megu_user_role(
  target_username text,
  new_role text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_username text := btrim(coalesce(target_username, ''));
  v_clean_role text := lower(btrim(coalesce(new_role, '')));
  v_user_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  if lower(coalesce(public.get_my_megu_role(), '')) <> 'admin' then
    raise exception 'Admin permission required.';
  end if;

  if v_clean_username !~ '^[A-Za-z0-9_]{3,24}$' then
    raise exception 'Enter a valid username.';
  end if;

  if v_clean_role not in ('player', 'tester', 'admin') then
    raise exception 'Role must be player, tester, or admin.';
  end if;

  update public.megu_saves
     set role = v_clean_role,
         updated_at = now()
   where lower(username) = lower(v_clean_username)
   returning user_id into v_user_id;

  if v_user_id is null then
    raise exception 'Account "%" not found.', v_clean_username;
  end if;

  return jsonb_build_object(
    'ok', true,
    'username', v_clean_username,
    'role', v_clean_role
  );
end;
$$;

revoke all on function public.admin_set_megu_user_role(text, text) from public, anon;
grant execute on function public.admin_set_megu_user_role(text, text) to authenticated;

-- Reset account password (admin only; uses pgcrypto bcrypt)
-- Test on your dev project first when updating auth.users directly.
drop function if exists public.admin_reset_megu_user_password(text, text);
create function public.admin_reset_megu_user_password(
  target_username text,
  new_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_clean_username text := btrim(coalesce(target_username, ''));
  v_user_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  if lower(coalesce(public.get_my_megu_role(), '')) <> 'admin' then
    raise exception 'Admin permission required.';
  end if;

  if v_clean_username !~ '^[A-Za-z0-9_]{3,24}$' then
    raise exception 'Enter a valid username.';
  end if;

  if char_length(coalesce(new_password, '')) < 6 then
    raise exception 'Password must be at least 6 characters.';
  end if;

  select s.user_id
    into v_user_id
    from public.megu_saves s
   where lower(s.username) = lower(v_clean_username)
   limit 1;

  if v_user_id is null then
    select u.id
      into v_user_id
      from auth.users u
     where lower(u.email) = lower(v_clean_username) || '@accounts.megu.invalid'
     limit 1;
  end if;

  if v_user_id is null then
    raise exception 'Account "%" not found.', v_clean_username;
  end if;

  update auth.users
     set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = v_user_id;

  return jsonb_build_object(
    'ok', true,
    'username', v_clean_username
  );
end;
$$;

revoke all on function public.admin_reset_megu_user_password(text, text) from public, anon;
grant execute on function public.admin_reset_megu_user_password(text, text) to authenticated;

-- ============================================================
-- 4. Public Discovery & House RPCs
-- ============================================================

-- Public discoverable profiles (omits private save_data; exposes safe fields)
drop function if exists public.get_megu_discoverable_profiles();
create function public.get_megu_discoverable_profiles()
returns table (
  user_id uuid,
  username text,
  pet_name text,
  pet_id text,
  level integer,
  shiny boolean,
  accessories jsonb,
  personal_message text
)
language sql
security definer
set search_path = public
as $$
  select
    s.user_id,
    s.username,
    s.pet_name,
    coalesce(s.save_data->>'petId', 'ID1') as pet_id,
    nullif(s.save_data->>'level', '')::integer as level,
    coalesce((s.save_data->>'shiny')::boolean, false) as shiny,
    coalesce(s.save_data->'accessories', '[]'::jsonb) as accessories,
    coalesce(s.save_data->>'personalMessage', '') as personal_message
  from public.megu_saves s
  where s.hide_from_discovery = false
  order by s.updated_at desc
  limit 200;
$$;

grant execute on function public.get_megu_discoverable_profiles() to anon, authenticated;

-- Public house view (exposes room layout + Study Room personalMessage)
drop function if exists public.get_megu_public_house(uuid);
create function public.get_megu_public_house(target_user_id uuid)
returns table (
  user_id uuid,
  username text,
  pet_name text,
  pet_id text,
  shiny boolean,
  bg integer,
  furn jsonb,
  accessories jsonb,
  personal_message text,
  message_board_messages jsonb
)
language sql
security definer
set search_path = public
as $$
  select
    s.user_id,
    s.username,
    s.pet_name,
    coalesce(s.save_data->>'petId', 'ID1') as pet_id,
    coalesce((s.save_data->>'shiny')::boolean, false) as shiny,
    coalesce(nullif(s.save_data->>'bg', '')::integer, 0) as bg,
    coalesce(s.save_data->'furn', '[]'::jsonb) as furn,
    coalesce(s.save_data->'accessories', '[]'::jsonb) as accessories,
    coalesce(s.save_data->>'personalMessage', '') as personal_message,
    coalesce(s.save_data->'messageBoardMessages', '[]'::jsonb) as message_board_messages
  from public.megu_saves s
  where s.user_id = target_user_id
    and (s.hide_from_discovery = false or s.user_id = auth.uid())
  limit 1;
$$;

grant execute on function public.get_megu_public_house(uuid) to anon, authenticated;

-- ============================================================
-- 5. Bootstrap your first admin account (run after signing up)
-- ============================================================
-- Replace 'your_username' and run manually once:
--
-- update public.megu_saves
--    set role = 'admin'
--  where lower(username) = lower('your_username');