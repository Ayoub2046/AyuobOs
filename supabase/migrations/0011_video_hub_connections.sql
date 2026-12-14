-- AYUOB OS — Connect YouTube Videos to Learning Paths, Projects, University Items & Daily Tracker with Auto-Tracked Sections

alter table if exists public.university_items
  add column if not exists linked_entity_type text
    check (linked_entity_type in ('learning_path', 'project', 'university_item')),
  add column if not exists linked_entity_id text,
  add column if not exists linked_entity_title text,
  add column if not exists linked_tracker_id text,
  add column if not exists auto_track_daily boolean not null default true,
  add column if not exists video_sections jsonb not null default '[]'::jsonb;

create index if not exists idx_university_items_linked_entity
  on public.university_items (user_id, linked_entity_type, linked_entity_id)
  where linked_entity_id is not null;
