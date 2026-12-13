# Deployment — AYUOB OS (Single Unified Vercel App + PWA)

AYUOB OS runs as **one single Astro application** at the repository root, serving both the React/Astro UI and the embedded Express API (`/api/*`, `/health`) on the **same origin** — plus full PWA support (`/manifest.webmanifest`, `/sw.js`, `/offline.html`).

## 1. Supabase Setup

1. Create a Supabase project.
2. Run all SQL migrations in `supabase/migrations/` in order (`0001` through `0006`).
3. Disable public sign-ups: **Authentication → Providers → Email → disable "Allow new users to sign up"**.
4. Create your Super Admin owner account locally:
   ```bash
   npm run seed -- <owner-email> <strong-password>
   ```
5. In **Authentication → URL Configuration**, set **Site URL** to your Vercel domain (e.g. `https://your-app.vercel.app`) and add `https://your-app.vercel.app/auth/callback` to **Redirect URLs**.

## 2. Deploy to Vercel (Single Project)

1. Import the GitHub repository in Vercel (**Root Directory:** `.` / default).
2. Vercel automatically detects **1 single Astro application**:
   - **Build Command:** `npm run build`
   - **Output:** `.vercel/output` (handled automatically by `@astrojs/vercel/serverless`)
3. Import your environment variables (**Project Settings → Environment Variables → Import .env**):
   - `PUBLIC_SUPABASE_URL`
   - `PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_ANON_KEY`
   - `NODE_ENV=production`
   - *(Optional)* `GITHUB_TOKEN`, `FRONTEND_URL` (for extra custom CORS origins)
4. Click **Deploy**. Both frontend pages and `/api/*` endpoints run together on the same Vercel URL.

## 3. Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:4321` (or your LAN IP on a mobile phone on the same Wi-Fi).
