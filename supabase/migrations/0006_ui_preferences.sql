-- AYUOB OS — UI preferences column on user_settings
-- Stores per-user accent color, UI density, sidebar collapse state, and starred projects.
-- Safe to run multiple times; API also persists seamlessly if applied later.

alter table public.user_settings
  add column if not exists ui_preferences jsonb not null default '{}'::jsonb;
g