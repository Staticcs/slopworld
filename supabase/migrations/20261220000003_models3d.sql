-- 3D models for residents (fal.ai image-to-3D), stored in our bucket.
alter table public.residents add column model_url text;
alter table public.residents add column model_status text not null default 'none'
  check (model_status in ('none', 'queued', 'processing', 'finalizing', 'ready', 'failed'));
alter table public.residents add column model_job jsonb;
alter table public.residents add column model_meta jsonb;
alter table public.residents add column model_attempts int not null default 0;
create index residents_model_status on public.residents (model_status);

alter table public.spend_ledger drop constraint if exists spend_ledger_kind_check;
alter table public.spend_ledger add constraint spend_ledger_kind_check check (kind in ('text', 'image', '3d'));

update storage.buckets set file_size_limit = 26214400,
  allowed_mime_types = array['image/png', 'image/webp', 'application/json', 'model/gltf-binary']
where id = 'slop';

-- demo cast: their bundled cutouts are the 3D source images
update public.residents set sprite_url = 'https://slopverse.fun/art/residents/' || slug || '/world.webp'
where is_demo and sprite_url is null;
