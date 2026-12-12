# AYUOB OS — Build. Track. Grow.

A private, full-stack personal command center for projects, tasks, goals, learning, research, business, notes, focus time, analytics and achievements.

## Architecture

| Layer | Technology | Responsibility |
| --- | --- | --- |
| `apps/web` | Astro + React + Bootstrap 5 | Routing, layouts, UI, interactive components |
| `apps/api` | Node.js + Express + TypeScript | Business logic, validation, rate limiting, GitHub integration, secure server operations |
| `supabase` | PostgreSQL + Auth + Storage + RLS | Database, identity, file storage, access control |
| Charts | Chart.js | Productivity, status and time-distribution analytics |

Supabase directly owns authentication and all user-scoped database operations; Express handles validated API endpoints, derived analytics, reminder/achievement sync and optional server-side GitHub integration. The service-role key exists only in the API environment.

## Quick start

```bash
npm install
cp .env.example .env                     # API/database credentials (monorepo root)
cp apps/web/.env.example apps/web/.env   # web app PUBLIC_* variables
npm run dev                             # web on http://localhost:4321
npm run dev:api                         # API on http://localhost:4000
```

> The web app reads `.env` from `apps/web`; the API reads the monorepo-root `.env` (and `apps/api/.env` if present).

Create the owner account (public registration is disabled):

```bash
npm run seed -- owner@example.com 'a-strong-password'
```

Apply the migrations in `supabase/migrations/` to your Supabase database (in filename order), then optionally run `supabase/seed.sql` to add the eight initial projects at 0% progress.

## Scripts

- `npm run dev` / `npm run dev:api` — development servers
- `npm run build` — production builds for web and API
- `npm run typecheck` — TypeScript checks
- `npm run lint` / `npm run format` — ESLint / Prettier
- `npm run seed -- <email> <password>` — administrative owner setup

## Documentation

- [Database schema & RLS](docs/DATABASE.md)
- [REST API](docs/API.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Implementation checklist](docs/IMPLEMENTATION.md)

## Security model

- All user-owned tables have `user_id`, RLS enabled and owner-only policies.
- The API verifies the Supabase JWT on every request and requires `profiles.is_owner = true`.
- `user_id` is derived from the verified token — request-body identity is never trusted.
- Uploads go to a private bucket under `<user_id>/…` with restrictive storage policies and type/size checks.
- No service-role or GitHub token is ever sent to the browser.
