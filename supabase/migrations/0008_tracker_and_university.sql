-- AYUOB OS — Project & Lesson Daily Habit Tracker + University Hub & Video Library

create table if not exists public.habit_trackers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  item_type text not null default 'project' check (item_type in ('project', 'lesson', 'habit')),
  project_id uuid references public.projects(id) on delete set null,
  course_id uuid references public.courses(id) on delete set null,
  learning_path_id uuid references public.learning_paths(id) on delete set null,
  color text not null default '#22c55e',
  assigned_days integer[] not null default '{0,1,2,3,4,5,6}',
  monthly_target integer not null default 20 check (monthly_target >= 1 and monthly_target <= 31),
  excluded_months text[] not null default '{}',
  only_month text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_habit_trackers_user on public.habit_trackers (user_id, created_at desc);

create table if not exists public.habit_tracker_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tracker_id uuid not null references public.habit_trackers(id) on delete cascade,
  log_date date not null,
  completed boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  unique (tracker_id, log_date)
);

create index if not exists idx_habit_tracker_logs_user_date
  on public.habit_tracker_logs (user_id, log_date desc);

create table if not exists public.university_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_type text not null check (item_type in ('assignment', 'presentation', 'project', 'video')),
  title text not null,
  course_name text not null default 'General',
  semester text,
  description text,
  status text not null default 'Pending',
  due_date date,
  grade text,
  external_url text,
  youtube_url text,
  youtube_id text,
  file_path text,
  file_name text,
  progress integer not null default 0 check (progress between 0 and 100),
  watched boolean not null default false,
  study_notes text,
  linked_note_id uuid references public.notes(id) on delete set null,
  linked_entity_type text check (linked_entity_type in ('learning_path', 'project', 'university_item')),
  linked_entity_id text,
  linked_entity_title text,
  linked_tracker_id text,
  auto_track_daily boolean not null default true,
  video_sections jsonb not null default '[]'::jsonb,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_university_items_user_type
  on public.university_items (user_id, item_type, created_at desc);

alter table public.habit_trackers enable row level security;
alter table public.habit_tracker_logs enable row level security;
alter table public.university_items enable row level security;

drop policy if exists "habit_trackers_owner_all" on public.habit_trackers;
create policy "habit_trackers_owner_all"
  on public.habit_trackers for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "habit_tracker_logs_owner_all" on public.habit_tracker_logs;
create policy "habit_tracker_logs_owner_all"
  on public.habit_tracker_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "university_items_owner_all" on public.university_items;
create policy "university_items_owner_all"
  on public.university_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.habit_trackers to authenticated;
grant select, insert, update, delete on public.habit_tracker_logs to authenticated;
grant select, insert, update, delete on public.university_items to authenticated;
grant all on public.habit_trackers to service_role;
grant all on public.habit_tracker_logs to service_role;
grant all on public.university_items to service_role;