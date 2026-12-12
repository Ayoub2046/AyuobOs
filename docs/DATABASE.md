# Database — AYUOB OS

## Migrations

Apply in order:

1. `0001_initial_schema.sql` — 25 tables, enums, constraints, foreign keys
2. `0002_indexes.sql` — indexes for user-scoped and filtered queries
3. `0003_triggers_and_functions.sql` — timestamps, completion dates, progress recalculation, new-user bootstrap
4. `0004_row_level_security.sql` — RLS on every user-owned table + private storage bucket policy

`seed.sql` is optional and inserts the eight initial projects with progress = 0, no invented deadlines, revenue or history. It also applies the editable owner profile details from the specification (only to a fresh default profile).

## Tables

`profiles`, `projects`, `project_milestones`, `tasks`, `subtasks`, `task_tags`, `calendar_events`, `goals`, `goal_milestones`, `learning_paths`, `courses`, `learning_sessions`, `skills`, `research_projects`, `research_papers`, `research_experiments`, `notes`, `note_tags`, `focus_sessions`, `clients`, `business_transactions`, `achievements`, `notifications`, `user_settings`, `activity_logs`.

Every table has a UUID primary key, a `user_id` foreign key to `auth.users`, `created_at`/`updated_at` where applicable, appropriate indexes and constraints.

## Progress calculation (explicit and consistent)

Projects store `progress_mode`:

- `auto_tasks`: `completed tasks / (all tasks except Cancelled) × 100`. Database triggers recompute after task insert, status/project change or delete.
- `auto_milestones`: `completed milestones / all milestone × 100`. Triggers recompute after milestone changes.
- `manual`: only the owner-set value is used. Saving manual progress switches the mode to `manual`, so automatic and manual values can never conflict.

Goal progress is derived from milestones when the goal has milestones; goals without milestones keep their explicitly set progress.

`completed_at` is maintained by triggers from status/completion flags.

## Row Level Security

All 25 tables enable (and force) RLS with four policies per table (`owner_select`, `owner_insert`, `owner_update`, `owner_delete`) scoped to `auth.uid() = user_id`. Anonymous users have no policies. The Express API uses the service role only after verifying the JWT and owner flag, and always filters by the verified user id.

Storage: private bucket `ayuob-files`; objects must live under `<user_id>/…`, max 5 MB, restricted MIME types.

## Testing access control

- Sign in as owner → reads/writes of your own rows succeed.
- Use the browser anon key directly without a session → all private reads return empty/denied by RLS.
- Try an id belonging to another user through the API → 404 (service role queries are still scoped by `user_id`).
- Non-owner Supabase user → API responds `403 OWNER_ONLY`.
