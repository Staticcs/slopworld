-- Slopworld schema v1 (Stage 4 foundation).
-- Rules: public tables are readable by everyone; private tables only by their owner.
-- Canonical world state (events, admissions, market records) is written ONLY by trusted workers
-- using the service role, which bypasses RLS. No insert/update policies exist for those tables.
-- Demo rows carry is_demo = true and are excluded from the public_* views.

create extension if not exists pgcrypto;

-- ---------- people ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text unique check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text check (char_length(display_name) <= 48),
  created_at timestamptz not null default now()
);

create table public.wallet_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  address text not null,
  network text not null,
  domain text not null,
  nonce text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  address text not null,
  network text not null,
  verified_at timestamptz not null,
  challenge_id uuid not null unique references public.wallet_challenges(id),
  unique (network, address)
);

-- ---------- world ----------
create table public.locations (
  id text primary key,                       -- e.g. 'slop-city'
  name text not null,
  kind text not null check (kind in ('district', 'landmark', 'spot')),
  district_id text references public.locations(id),
  x int, y int,
  description text check (char_length(description) <= 500),
  created_at timestamptz not null default now()
);

create table public.residents (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  owner_id uuid references auth.users(id) on delete set null,
  name text not null check (char_length(name) between 1 and 40),
  fusion text not null check (char_length(fusion) <= 80),
  occupation text check (char_length(occupation) <= 80),
  voice text check (char_length(voice) <= 160),
  bio text check (char_length(bio) <= 400),
  goal text check (char_length(goal) <= 160),
  weakness text check (char_length(weakness) <= 160),
  traits jsonb not null default '{}'::jsonb,
  motion text not null default 'feet' check (motion in ('wheels','feet','hover','hop','shuffle','tentacles')),
  home_location text references public.locations(id),
  status text not null default 'active' check (status in ('active', 'dormant', 'hidden')),
  current_thought text check (char_length(current_thought) <= 120),
  memory_summary text check (char_length(memory_summary) <= 600),
  notoriety int not null default 0,
  is_demo boolean not null default false,
  admitted_at timestamptz,                  -- set only by the worker after a verified launch (or demo seed)
  created_at timestamptz not null default now()
);

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid references public.residents(id) on delete cascade,
  draft_id uuid,
  kind text not null check (kind in ('portrait', 'world', 'thumb', 'profile_scene', 'pose', 'news')),
  version int not null default 1,
  storage_path text not null,
  width int, height int,
  ground_point jsonb,                       -- {"x":0.6,"y":0.97}
  provider text, model text,
  status text not null default 'candidate' check (status in ('candidate', 'approved', 'stale', 'rejected')),
  created_at timestamptz not null default now(),
  unique (resident_id, kind, version)
);

create table public.relationships (
  a uuid not null references public.residents(id) on delete cascade,
  b uuid not null references public.residents(id) on delete cascade,
  affinity int not null default 0 check (affinity between -100 and 100),
  kind text check (kind in ('rival', 'friend', 'client', 'wary', 'neutral')),
  note text check (char_length(note) <= 160),
  updated_at timestamptz not null default now(),
  primary key (a, b),
  check (a <> b)
);

create table public.world_events (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,     -- prevents double application by retried jobs
  kind text not null check (kind in ('encounter', 'world_event', 'arrival', 'departure', 'routine')),
  location_id text references public.locations(id),
  participants uuid[] not null default '{}',
  beat text check (char_length(beat) <= 200),
  lines jsonb not null default '[]'::jsonb, -- [{speakerId,text}] max 4 x 85 chars, validated by worker
  effects jsonb not null default '[]'::jsonb,
  narrative_at timestamptz not null default now(),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index world_events_time on public.world_events (narrative_at desc);

create table public.memories (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references public.residents(id) on delete cascade,
  event_id uuid not null references public.world_events(id) on delete cascade,
  fact text not null check (char_length(fact) <= 200),
  is_rumor boolean not null default false,
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (resident_id, event_id, fact)
);

create table public.articles (
  id uuid primary key default gen_random_uuid(),
  headline text not null check (char_length(headline) <= 75),
  body text not null check (char_length(body) <= 1200),
  event_ids uuid[] not null,
  participant_ids uuid[] not null,
  illustration_asset uuid references public.assets(id),
  is_demo boolean not null default false,
  published_at timestamptz not null default now()
);

-- ---------- creation (private) ----------
create table public.drafts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text check (char_length(title) <= 60),
  current_version int not null default 1,
  status text not null default 'editing' check (status in ('editing', 'approved', 'launching', 'launched', 'abandoned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.draft_versions (
  draft_id uuid not null references public.drafts(id) on delete cascade,
  version int not null,
  concept jsonb not null,                   -- creature, object, occupation, personality, ability, weakness, meter
  locked_fields text[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key (draft_id, version)
);

create table public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  draft_id uuid references public.drafts(id) on delete cascade,
  kind text not null check (kind in ('suggest', 'character', 'art_brief', 'portrait', 'cutout', 'profile_scene', 'review')),
  submission_key text not null,             -- hash of draft+version+kind: two clicks → one job
  status text not null default 'queued' check (status in ('queued', 'rendering', 'checking', 'ready', 'declined', 'failed_retryable', 'budget_exhausted', 'cancelled')),
  claimed_until timestamptz,
  attempts int not null default 0,
  result jsonb,
  error text,
  cost_usd numeric(10,4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, submission_key)
);

create table public.usage_reservations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,  -- null = global/system spend
  job_id uuid unique references public.generation_jobs(id) on delete cascade,
  reserved_usd numeric(10,4) not null check (reserved_usd >= 0),
  settled_usd numeric(10,4),
  status text not null default 'held' check (status in ('held', 'settled', 'released')),
  created_at timestamptz not null default now()
);

-- ---------- social ----------
create table public.follows (
  user_id uuid not null references auth.users(id) on delete cascade,
  resident_id uuid not null references public.residents(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, resident_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_kind text not null check (target_kind in ('resident', 'asset', 'event', 'article')),
  target_id text not null,
  reason text not null check (char_length(reason) <= 500),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_kind, target_id)
);

create table public.blocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  target_kind text not null,
  target_id text not null,
  primary key (user_id, target_kind, target_id)
);

-- ---------- launches & markets (Stage 7; nothing here is live until configured) ----------
create table public.launches (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null unique references public.drafts(id),   -- one launch per draft
  owner_id uuid not null references auth.users(id),
  resident_id uuid unique references public.residents(id),
  network text not null,
  mode text not null default 'demo' check (mode in ('demo', 'test', 'production')),
  status text not null default 'pending' check (status in ('pending', 'metadata', 'wallet_review', 'mint_confirmed', 'pool_funding', 'pool_verified', 'admitted', 'failed')),
  token_mint text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (network, token_mint)
);

create table public.transaction_steps (
  id uuid primary key default gen_random_uuid(),
  launch_id uuid not null references public.launches(id) on delete cascade,
  step text not null,
  signature text,
  status text not null default 'pending' check (status in ('pending', 'submitted', 'confirmed', 'rejected', 'failed')),
  detail jsonb,
  created_at timestamptz not null default now(),
  unique (launch_id, step),
  unique (signature)
);

create table public.pools (
  id uuid primary key default gen_random_uuid(),
  network text not null,
  program_id text not null,
  pool_address text not null,
  mint_a text not null,
  mint_b text not null,
  launch_id uuid references public.launches(id),
  verified_at timestamptz,
  unique (network, pool_address)
);

create table public.market_observations (
  id bigint generated always as identity primary key,
  pool_id uuid not null references public.pools(id) on delete cascade,
  observed_at timestamptz not null,
  source text not null,
  price_in_main numeric,
  liquidity_main numeric,
  volume_24h_main numeric,
  unique (pool_id, observed_at, source)
);

-- ---------- moderation ----------
create table public.moderation_queue (
  id uuid primary key default gen_random_uuid(),
  target_kind text not null,
  target_id text not null,
  reason text not null,
  state text not null default 'pending' check (state in ('pending', 'approved', 'hidden')),
  created_at timestamptz not null default now()
);

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.wallet_challenges enable row level security;
alter table public.wallets enable row level security;
alter table public.locations enable row level security;
alter table public.residents enable row level security;
alter table public.assets enable row level security;
alter table public.relationships enable row level security;
alter table public.world_events enable row level security;
alter table public.memories enable row level security;
alter table public.articles enable row level security;
alter table public.drafts enable row level security;
alter table public.draft_versions enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.usage_reservations enable row level security;
alter table public.follows enable row level security;
alter table public.reports enable row level security;
alter table public.blocks enable row level security;
alter table public.launches enable row level security;
alter table public.transaction_steps enable row level security;
alter table public.pools enable row level security;
alter table public.market_observations enable row level security;
alter table public.moderation_queue enable row level security;

-- public reads
create policy "profiles readable" on public.profiles for select using (true);
create policy "own profile write" on public.profiles for insert with check ((select auth.uid()) = id);
create policy "own profile update" on public.profiles for update using ((select auth.uid()) = id);
create policy "locations readable" on public.locations for select using (true);
create policy "admitted residents readable" on public.residents for select using (status <> 'hidden' and admitted_at is not null);
create policy "owner sees own residents" on public.residents for select using ((select auth.uid()) = owner_id);
create policy "approved assets readable" on public.assets for select using (status = 'approved');
create policy "relationships readable" on public.relationships for select using (true);
create policy "events readable" on public.world_events for select using (true);
create policy "memories readable" on public.memories for select using (true);
create policy "articles readable" on public.articles for select using (true);
create policy "verified pools readable" on public.pools for select using (verified_at is not null);
create policy "observations readable" on public.market_observations for select using (true);

-- private: owner only
create policy "own wallets" on public.wallets for select using ((select auth.uid()) = user_id);
create policy "own challenges" on public.wallet_challenges for select using ((select auth.uid()) = user_id);
create policy "own drafts read" on public.drafts for select using ((select auth.uid()) = owner_id);
create policy "own drafts insert" on public.drafts for insert with check ((select auth.uid()) = owner_id);
create policy "own drafts update" on public.drafts for update using ((select auth.uid()) = owner_id);
create policy "own draft versions read" on public.draft_versions for select
  using (exists (select 1 from public.drafts d where d.id = draft_id and d.owner_id = (select auth.uid())));
create policy "own draft versions insert" on public.draft_versions for insert
  with check (exists (select 1 from public.drafts d where d.id = draft_id and d.owner_id = (select auth.uid())));
create policy "own jobs read" on public.generation_jobs for select using ((select auth.uid()) = owner_id);
create policy "own reservations read" on public.usage_reservations for select using ((select auth.uid()) = owner_id);
create policy "own follows" on public.follows for select using ((select auth.uid()) = user_id);
create policy "follow" on public.follows for insert with check ((select auth.uid()) = user_id);
create policy "unfollow" on public.follows for delete using ((select auth.uid()) = user_id);
create policy "file report" on public.reports for insert with check ((select auth.uid()) = reporter_id);
create policy "own reports" on public.reports for select using ((select auth.uid()) = reporter_id);
create policy "own blocks" on public.blocks for select using ((select auth.uid()) = user_id);
create policy "block" on public.blocks for insert with check ((select auth.uid()) = user_id);
create policy "unblock" on public.blocks for delete using ((select auth.uid()) = user_id);
create policy "own launches" on public.launches for select using ((select auth.uid()) = owner_id);
create policy "own launch steps" on public.transaction_steps for select
  using (exists (select 1 from public.launches l where l.id = launch_id and l.owner_id = (select auth.uid())));
-- generation_jobs, usage_reservations, world_events, residents, launches, pools, market_observations,
-- moderation_queue: writes go through the service role only (trusted server routes / workers).

-- ---------- public feed views (never include demo rows) ----------
create view public.public_feed with (security_invoker = true) as
  select id, kind, location_id, participants, beat, lines, narrative_at
  from public.world_events where not is_demo;
