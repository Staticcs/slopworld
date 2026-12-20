-- pump.fun launches paired to the main coin. Written only by server routes using the service role.

-- durable spend ledger: daily caps hold across every serverless instance
create table public.spend_ledger (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('text', 'image')),
  usd numeric(10,4) not null,
  ip_hash text,
  created_at timestamptz not null default now()
);
create index spend_ledger_day on public.spend_ledger (created_at);
alter table public.spend_ledger enable row level security;

-- studio drafts (anonymous until auth lands; the server only accepts its own stored images)
create table public.slop_drafts (
  id uuid primary key default gen_random_uuid(),
  concept text check (char_length(concept) <= 400),
  character jsonb,
  visual jsonb,
  image_path text,          -- storage path of the transparent cutout
  token_image_path text,    -- square composite used as the coin image
  sprite_meta jsonb,        -- {w,h,anchor:[x,y]}
  image_count int not null default 0,
  status text not null default 'editing' check (status in ('editing', 'launching', 'launched')),
  mint text unique,
  creator_wallet text,
  ip_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.slop_drafts enable row level security;

-- launches no longer require an auth user; wallet is the identity for now
alter table public.launches alter column draft_id drop not null;
alter table public.launches alter column owner_id drop not null;
alter table public.launches drop constraint if exists launches_draft_id_fkey;
alter table public.launches add column slop_draft_id uuid unique references public.slop_drafts(id);
alter table public.launches add column creator_wallet text;
alter table public.launches add column quote_mint text;
alter table public.launches add column metadata_uri text;
alter table public.launches add column signature text unique;

-- residents get token + art fields
alter table public.residents add column ticker text check (ticker ~ '^[A-Z0-9]{1,10}$');
alter table public.residents add column token_mint text unique;
alter table public.residents add column quote_mint text;
alter table public.residents add column creator_wallet text;
alter table public.residents add column sprite_url text;
alter table public.residents add column sprite_meta jsonb;
alter table public.residents add column portrait_url text;
alter table public.residents add column height_world int not null default 130 check (height_world between 60 and 220);

-- public bucket for coin images and metadata JSON; only the service role writes
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('slop', 'slop', true, 8388608, array['image/png', 'image/webp', 'application/json'])
on conflict (id) do nothing;

-- daily spend totals for caps (service role only)
create or replace function public.spend_today(k text default null, ip text default null)
returns table (usd numeric, n bigint) language sql stable set search_path = public as $$
  select coalesce(sum(s.usd), 0), count(*) from public.spend_ledger s
  where s.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
    and (k is null or s.kind = k) and (ip is null or s.ip_hash = ip)
$$;
revoke execute on function public.spend_today(text, text) from public, anon, authenticated;
