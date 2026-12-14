-- AYUOB OS — Per-month tracker exclusion & single-month scoping
alter table if exists public.habit_trackers
  add column if not exists excluded_months text[] not null default '{}',
  add column if not exists only_month text;
