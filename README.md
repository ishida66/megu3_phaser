# Kawaii Pet MEGU! — Supabase & Cloudflare Pages Setup Guide

Clean installation guide for hosting **Kawaii Pet MEGU!** (static Phaser 3 web game, no build step) on **Cloudflare Pages** with **Supabase** as the backend.

> **Security note:** Never put a Supabase `service_role` / secret key in `index.html`, `_headers`, or any file committed to GitHub. Only the **publishable / anon key** belongs in frontend code.

---

## Project Config Layout

```text
megu3_phaser/
├── index.html
├── _headers                              # Cloudflare Pages HTTP headers (revalidation & security)
├── wrangler.jsonc                        # Cloudflare Wrangler config (optional, for CLI deploys)
├── .cfignore                             # Exclude dev/backend files from CDN deploys
└── supabase/
    ├── config.toml                       # Supabase CLI local config
    └── migrations/
        └── 0001_initial_schema.sql       # Starter schema, RLS policies, and public RPCs
```

---

## 1. Supabase Setup

### 1.1 Create Development & Production Projects

`index.html` automatically selects the environment based on hostname:

- **`development`** — `file://`, `localhost`, `::1`, `.local`, and private LAN IPs (`10.x`, `172.16–31.x`, `192.168.x`)
- **`production`** — deployed domains (Cloudflare Pages, GitHub Pages, custom domains)

1. Go to the [Supabase Dashboard](https://supabase.com/dashboard).
2. Create two projects: e.g. `megu-dev` and `megu-prod`.
3. In each project, open **Project Settings → API Keys** and copy:
   - **Project URL** (`https://<PROJECT_REF>.supabase.co`)
   - **Publishable / Anon Key** (`sb_publishable_...` or legacy `anon` JWT)

### 1.2 Configure Authentication

MEGU uses username/password login without requiring a real email inbox:

1. Go to **Authentication → Providers → Email**.
2. Keep **Email** enabled.
3. Turn **Confirm email** **OFF**.
4. Go to **Authentication → URL Configuration**:
   - **Site URL (`megu-dev`)**: `http://localhost:8000`
   - **Site URL (`megu-prod`)**: `https://YOUR_PROJECT.pages.dev` *(or your custom domain)*
   - **Redirect URLs**: add `http://localhost:*` and `https://YOUR_PROJECT.pages.dev/**`

### 1.3 Add `supabase/config.toml` *(optional, for Supabase CLI)*

```bash
npm install -g supabase
supabase login
supabase link --project-ref YOUR_DEV_PROJECT_REF
```

```toml
project_id = "megu-dev"

[api]
enabled = true
port = 54321
schemas = ["public", "storage"]
extra_search_path = ["public"]
max_rows = 1000

[db]
port = 54322
major_version = 15

[studio]
enabled = true
port = 54323

[auth]
enabled = true
site_url = "http://localhost:8000"
additional_redirect_urls = [
  "http://localhost:8000/**",
  "http://127.0.0.1:8000/**",
  "https://YOUR_PROJECT.pages.dev/**"
]
enable_signup = true

[auth.email]
enable_signup = true
enable_confirmations = false
double_confirm_changes = false
```

### 1.4 Run `supabase/migrations/0001_initial_schema.sql`

> Treat this SQL as a **starter template**. Run it in **SQL Editor → New Query** for both projects (or via `supabase db push`), and adjust column names if your existing `MeguAccounts.js` queries differ.

```sql
-- ============================================================
-- MEGU starter schema: saves, RLS, and public RPCs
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

-- Row Level Security: users can only read/write their own save row directly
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

-- Public discoverable profiles RPC (omits private save_data; exposes safe fields)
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

-- Public house view RPC (exposes room state + Study Room personalMessage)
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
```

Push via CLI (optional):

```bash
supabase db push
```

### 1.5 Update `index.html`

Set your project URLs and publishable keys inside `window.MEGU_BACKEND_CONFIGS`:

```js
window.MEGU_BACKEND_CONFIGS = Object.freeze({
  development: Object.freeze({
    supabaseUrl: 'https://YOUR_DEV_PROJECT_REF.supabase.co',
    supabaseAnonKey: 'YOUR_DEV_PUBLISHABLE_KEY'
  }),
  production: Object.freeze({
    supabaseUrl: 'https://YOUR_PROD_PROJECT_REF.supabase.co',
    supabaseAnonKey: 'YOUR_PROD_PUBLISHABLE_KEY'
  })
});
```

---

## 2. Cloudflare Pages Setup

### 2.1 Add `_headers` at the repo root

Ensures HTML/JS/JSON always revalidate while keeping image/audio assets fast (and still bustable via `?__megu_reload=` query tokens):

```text
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin

/
  Cache-Control: no-cache, must-revalidate

/index.html
  Cache-Control: no-cache, must-revalidate

/js/*
  Cache-Control: no-cache, must-revalidate

/js/config/menus/*.json
  Cache-Control: no-cache, must-revalidate

/assets/json/*.json
  Cache-Control: no-cache, must-revalidate

/assets/*
  Cache-Control: public, max-age=604800
```

### 2.2 Add `.cfignore` at the repo root

Keeps dev scripts, migrations, and repo metadata off the live CDN:

```text
.git
.github
node_modules
supabase
tools
*.py
*.md
*.zip
```

### 2.3 Add `wrangler.jsonc` at the repo root *(optional, for CLI deploys)*

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "megu3-phaser",
  "compatibility_date": "2026-12-01",
  "pages_build_output_dir": "."
}
```

### 2.4 Deploy

#### Option A — GitHub Auto-Deploy (Recommended)

1. Go to the [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages → Create → Pages → Connect to Git**.
2. Select your repository and branch (`main`).
3. Build settings:
   - **Framework preset**: `None`
   - **Build command**: *(leave blank)*
   - **Build output directory**: `/` *(or `.`)*
4. Click **Save and Deploy**. Every push to `main` deploys automatically.

#### Option B — Manual CLI Deploy (Wrangler)

```bash
npm install -g wrangler
wrangler login
wrangler pages project create megu3-phaser --production-branch=main
wrangler pages deploy . --project-name=megu3-phaser
```

### 2.5 Optional: Custom Domain

1. In **Workers & Pages → `megu3-phaser` → Custom domains**, add your domain (e.g. `megu.example.com`).
2. Cloudflare provisions HTTPS automatically.
3. Add the domain to **Supabase → Authentication → URL Configuration** (`Site URL` and `Redirect URLs` on `megu-prod`).

---

## 3. Verification Checklist

1. **Local dev test**
   ```bash
   python3 -m http.server 8000
   ```
   Open `http://localhost:8000` and confirm DevTools Console prints:
   ```text
   [MEGU] Development environment selected. { backendConfigured: true }
   ```

2. **Production deploy test**
   Open `https://YOUR_PROJECT.pages.dev` and confirm DevTools Console prints:
   ```text
   [MEGU] Production environment selected.
   ```

3. **Cache header test**
   In DevTools → **Network**, select `index.html` and confirm Response Headers include:
   ```text
   cache-control: no-cache, must-revalidate
   ```

4. **Database & RPC test**
   - Create an account, save progress, and refresh to confirm persistence in `public.megu_saves`.
   - Set a `personalMessage` in the Study Room, then run in the console:
     ```js
     fetchMeguPublicProfiles().then(console.log);
     ```
     Confirm `personalMessage` is returned.

> **File size note:** Cloudflare Pages has a **25 MiB per-file limit**. Your `2048×2048` spritesheets built with `tools/build_spritesheets.py` are well under this limit.