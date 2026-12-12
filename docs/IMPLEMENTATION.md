# Implementation checklist

## Phase 1 — Foundation ✅
- Astro + React + Bootstrap 5 + Bootstrap Icons, Chart.js, RHF, Zod
- Monorepo: `apps/web`, `apps/api`, `supabase`, `docs`
- Design tokens, reusable UI kit, dark/light themes, ESLint/Prettier, TS, env examples

## Phase 2 — Authentication ✅
- `/login`, `/forgot-password`, `/reset-password`, `/auth/callback`, `/unauthorized`
- Supabase Auth, remember-session choice, protected route guard, secure logout
- Owner-only access enforced in API + RLS; public registration disabled in Supabase config

## Phase 3 — Database ✅
- 25 tables with UUID keys, FKs, constraints and indexes
- RLS owner policies on every user-owned table, private storage bucket
- Progress/timestamp triggers and new-user bootstrap
- Optional seed with the eight initial projects at 0% (no invented facts)

## Phase 4 — Core dashboard ✅
- Sidebar (collapsible + mobile), navbar, breadcrumbs, global search, notification center, profile menu
- All requested dashboard statistics from real records; charts, deadlines, schedule, activity, quick actions

## Phase 5 — Projects & tasks ✅
- Grid/list/Kanban/timeline views, CRUD, milestones, defined progress methods
- Task CRUD, subtasks, tags, filters, drag-and-drop Kanban, daily checklist, overdue detection, history

## Phase 6 — Personal productivity ✅
- Calendar (day/week/month, 7 event types, links to projects/tasks)
- Goals (6 categories, milestones, measurable values, long-term vision page)
- Learning (paths, courses, sessions, skills, study hours)
- Research (projects, papers, experiments, publication statuses)
- Notes (Markdown editor + preview, sanitized output, tags, pin/archive, links)
- Focus Pomodoro (25/5/15/custom, sessions saved to DB, real stats)

## Phase 7 — Business & analytics ✅
- JSOM TECH workspace: business projects, clients, assignments, ideas, optional private finance
- Analytics with real metrics and five chart types; date filters
- Reports with CSV/PDF export; achievements (manual + verified automatic)

## Phase 8 — Advanced features ✅
- Notification center with sync from overdue tasks/deadlines/goals, preferences
- Optional server-side GitHub integration with graceful degradation
- JSON data export, dark mode, i18n scaffold ready for Somali

## Phase 9 — Testing & deployment ✅ (code complete; runtime verification requires credentials)
- `npm run typecheck`, `npm run build`
- Deployment guide and production checklist
- Runtime RLS/CRUD verification steps documented in DATABASE.md

> Runtime authentication and CRUD verification require real Supabase credentials; no mock data or fake statistics are used anywhere.
