-- AYUOB OS — Dedicated Recycle Bin table for soft-restore of deleted records
create table if not exists public.recycle_bin (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_table text not null,
  entity_type text not null,
  original_id uuid not null,
  title text not null,
  subtitle text,
  payload jsonb not null,
  related_data jsonb not null default '{}'::jsonb,
  deleted_at timestamptz not null default now()
);

create index if not exists idx_recycle_bin_user_deleted
  on public.recycle_bin (user_id, deleted_at desc);

create index if not exists idx_recycle_bin_user_entity
  on public.recycle_bin (user_id, entity_type);

alter table public.recycle_bin enable row level security;

drop policy if exists "recycle_bin_owner_all" on public.recycle_bin;
create policy "recycle_bin_owner_all"
  on public.recycle_bin
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.recycle_bin to authenticated;
grant all on public.recycle_bin to service_role;
