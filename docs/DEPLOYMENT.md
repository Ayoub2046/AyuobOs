# Deployment — AYUOB OS

## Supabase

1. Create a Supabase project.
2. Run `supabase/migrations/*.sql` in order (SQL editor or `supabase db push`).
3. Disable public sign-ups: Authentication → Providers → Email → disable "Allow new users to sign up".
4. Run `npm run seed -- <owner-email> <strong-password>` locally with service-role credentials to create the owner account.
5. Optionally run `supabase/seed.sql` for the eight initial projects.
6. Set the auth site URL and redirect URL to your production domain and `/auth/callback`.
7. Configure email templates / SMTP for password reset links.

## Web (Vercel / static host)

- Root directory: `apps/web`
- Build command: `npm run build` (or `npm run build:web` from the monorepo root)
- Output: `.vercel/output` (Vercel serverless adapter — required for dynamic `/projects/[id]` and `/tasks/[id]` routes)
- Environment: `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `PUBLIC_API_URL`
- Set `PUBLIC_API_URL` to your deployed API origin.

## API (Node host)

- Root directory: monorepo root; start command: `npm run build:api && npm run start -w apps/api`
- Environment: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `PORT`, `FRONTEND_URL`, `NODE_ENV=production`, optional `GITHUB_TOKEN`.
- Use a process manager/container and HTTPS termination. Never expose the service role key to the browser.

## Separate environments

Keep distinct Supabase projects (or at least distinct env files) for development and production. `.env` files are git-ignored; only `.env.example` is committed.

## Production checklist

- [x] Real Supabase Auth login, reset and logout
- [x] Owner-only API authorization and RLS on all tables
- [x] All 19 application routes implemented
- [x] CRUD across all modules and real statistics
- [x] CSV/PDF exports and data export
- [x] Dark/light theme and responsive layouts
- [x] Build and typecheck scripts
- [ ] Apply migrations to your Supabase project
- [ ] Create the owner account and verify login
- [ ] Run the RLS access-control tests in DATABASE.md
