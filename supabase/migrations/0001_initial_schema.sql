-- AYUOB OS — initial schema (all user-owned records carry user_id)
-- Run against a Supabase Postgres database (PostgreSQL 15; gen_random_uuid is built in).

-- ------------------------------------------------------------------ enums
do $$ begin
  create type public.project_status as enum ('Idea','Planning','In Progress','On Hold','In Review','Completed','Archived');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.priority_level as enum ('Low','Medium','High','Critical');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.progress_mode as enum ('manual','auto_tasks','auto_milestones');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.task_status as enum ('To Do','In Progress','Review','Completed','Cancelled');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.event_type as enum ('Personal','Academic','Business','Project deadline','Meeting','Learning','Research');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.goal_category as enum ('Daily','Weekly','Monthly','Quarterly','Annual','Five-Year Vision');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.goal_status as enum ('Not Started','In Progress','Completed','Paused','Cancelled');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.publication_status as enum ('Idea','Drafting','In Progress','Submitted','Under Review','Published');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.note_category as enum ('Personal','Technical','Academic','Research','Business','Meeting','Ideas');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.focus_session_type as enum ('focus','short_break','long_break','custom');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.transaction_type as enum ('revenue','expense');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.notification_type as enum ('task_reminder','overdue','upcoming_deadline','project_milestone','goal_reminder','system');
exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------------ 1. profiles
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  full_name text not null default 'AYUOB OS Owner',
  email text,
  professional_identity text not null default '',
  company text not null default '',
  academic_institution text not null default '',
  interests text[] not null default '{}',
  programming_languages text[] not null default '{}',
  long_term_vision text not null default '',
  daily_available_minutes integer not null default 120 check (daily_available_minutes >= 0),
  avatar_url text,
  phone text,
  location text,
  bio text,
  is_owner boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 2. projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 200),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  category text not null default 'General',
  status public.project_status not null default 'Idea',
  priority public.priority_level not null default 'Medium',
  progress numeric(5,2) not null default 0 check (progress >= 0 and progress <= 100),
  -- Manual progress is authoritative only in manual mode. Auto modes are
  -- recalculated by database triggers; changing mode does not silently keep
  -- a stale value (the trigger recalculates immediately when switching).
  progress_mode public.progress_mode not null default 'auto_tasks',
  start_date date,
  deadline date,
  completed_at timestamptz,
  repository_url text,
  deployment_url text,
  documentation_url text,
  project_image text,
  technologies text[] not null default '{}',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug)
);

-- ------------------------------------------------------------------ 3. project_milestones
create table if not exists public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  description text,
  due_date date,
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 4. tasks
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 300),
  description text,
  status public.task_status not null default 'To Do',
  priority public.priority_level not null default 'Medium',
  category text not null default 'General',
  start_date date,
  due_date date,
  estimated_minutes integer not null default 0 check (estimated_minutes >= 0),
  actual_minutes integer not null default 0 check (actual_minutes >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 5. subtasks
create table if not exists public.subtasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  title text not null,
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 6. task_tags
create table if not exists public.task_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  tag text not null check (char_length(trim(tag)) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (task_id, tag)
);

-- ------------------------------------------------------------------ 7. calendar_events
create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  type public.event_type not null default 'Personal',
  start_at timestamptz not null,
  end_at timestamptz,
  all_day boolean not null default false,
  location text,
  project_id uuid references public.projects(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  color text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at is null or end_at >= start_at)
);

-- ------------------------------------------------------------------ 8. goals
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  category public.goal_category not null default 'Weekly',
  target_date date,
  status public.goal_status not null default 'Not Started',
  progress numeric(5,2) not null default 0 check (progress >= 0 and progress <= 100),
  success_criteria text,
  measurable boolean not null default false,
  target_value numeric,
  current_value numeric not null default 0,
  unit text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 9. goal_milestones
create table if not exists public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  title text not null,
  due_date date,
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 10. learning_paths
create table if not exists public.learning_paths (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  category text not null default 'Software Engineering',
  status text not null default 'Not Started',
  progress numeric(5,2) not null default 0 check (progress >= 0 and progress <= 100),
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 11. courses
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  learning_path_id uuid references public.learning_paths(id) on delete set null,
  title text not null,
  provider text,
  category text not null default 'Software Engineering',
  description text,
  url text,
  status text not null default 'Not Started',
  progress numeric(5,2) not null default 0 check (progress >= 0 and progress <= 100),
  hours_total numeric(6,2) not null default 0 check (hours_total >= 0),
  hours_completed numeric(6,2) not null default 0 check (hours_completed >= 0),
  certificate_url text,
  certificate_name text,
  started_at date,
  completed_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 12. learning_sessions
create table if not exists public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  learning_path_id uuid references public.learning_paths(id) on delete set null,
  course_id uuid references public.courses(id) on delete set null,
  title text not null,
  session_date date not null default current_date,
  duration_minutes integer not null check (duration_minutes > 0),
  notes text,
  resource_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 13. skills
create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null default 'Software Engineering',
  level integer not null default 0 check (level between 0 and 100),
  target_level integer not null default 100 check (target_level between 0 and 100),
  notes text,
  last_assessed_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

-- ------------------------------------------------------------------ 14. research_projects
create table if not exists public.research_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  research_questions text[] not null default '{}',
  hypothesis text,
  literature_review text,
  datasets text[] not null default '{}',
  status text not null default 'Idea',
  start_date date,
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 15. research_papers
create table if not exists public.research_papers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  research_project_id uuid references public.research_projects(id) on delete set null,
  title text not null,
  authors text,
  journal text,
  doi text,
  publication_date date,
  abstract text,
  document_url text,
  status public.publication_status not null default 'Idea',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 16. research_experiments
create table if not exists public.research_experiments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  research_project_id uuid not null references public.research_projects(id) on delete cascade,
  title text not null,
  hypothesis text,
  method text,
  results text,
  status text not null default 'Planned',
  run_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 17. notes
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  content text not null default '',
  category public.note_category not null default 'Personal',
  pinned boolean not null default false,
  archived boolean not null default false,
  project_id uuid references public.projects(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 18. note_tags
create table if not exists public.note_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  tag text not null check (char_length(trim(tag)) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (note_id, tag)
);

-- ------------------------------------------------------------------ 19. focus_sessions
create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  session_type public.focus_session_type not null default 'focus',
  duration_minutes integer not null check (duration_minutes > 0),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  completed boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at)
);

-- ------------------------------------------------------------------ 20. clients
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  email text,
  phone text,
  company text,
  status text not null default 'Active',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 21. business_transactions
create table if not exists public.business_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type public.transaction_type not null,
  category text not null default 'General',
  description text,
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null default 'USD',
  transaction_date date not null default current_date,
  project_id uuid references public.projects(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  is_private boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 22. achievements
create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  category text not null default 'Personal Achievements',
  source text not null default 'manual' check (source in ('manual','auto')),
  source_ref uuid,
  earned_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists achievements_auto_unique
  on public.achievements (user_id, source, source_ref, category)
  where source = 'auto' and source_ref is not null;

-- ------------------------------------------------------------------ 23. notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type public.notification_type not null default 'system',
  title text not null,
  message text,
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 24. user_settings
create table if not exists public.user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  theme text not null default 'light' check (theme in ('light','dark','system')),
  language text not null default 'en' check (language in ('en','so')),
  timezone text not null default 'UTC',
  notification_preferences jsonb not null default '{"task_reminder":true,"overdue":true,"upcoming_deadline":true,"project_milestone":true,"goal_reminder":true,"system":true}'::jsonb,
  daily_goal_minutes integer not null default 120 check (daily_goal_minutes >= 0),
  weekly_goal_minutes integer not null default 600 check (weekly_goal_minutes >= 0),
  financial_modules_enabled boolean not null default false,
  github_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ 25. activity_logs
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
