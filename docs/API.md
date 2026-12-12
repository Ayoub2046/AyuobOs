# REST API — AYUOB OS

Base URL: `PUBLIC_API_URL` (default `http://localhost:4000`).

Every request except `/health` requires `Authorization: Bearer <supabase-access-token>`. The API verifies the token with Supabase Auth and confirms the owner profile before handling the request. Client-provided `user_id` values are ignored.

## Response format

```json
{ "success": true, "data": ..., "error": null, "meta": { "total": 42, "page": 1, "page_size": 25, "total_pages": 2 } }
{ "success": false, "data": null, "error": { "code": "VALIDATION_ERROR", "message": "...", "details": {} } }
```

Common query parameters: `page`, `page_size`, `sort`, `dir=asc|desc`, `q` (search), `from`, `to` (date range), plus resource filters such as `status`, `priority`, `project_id`, `category`, `read`.

## Endpoints

| Group | Routes |
| --- | --- |
| `/api/profile` | `GET/PATCH /me`, `GET/PATCH /settings`, `GET/POST /avatar-url`, `GET /activity`, `DELETE /account` |
| `/api/projects` | CRUD, `PATCH /:id/progress` (manual progress) |
| `/api/milestones` | CRUD (project milestones), `/api/milestones/goals` CRUD (goal milestones) |
| `/api/tasks` | CRUD, `PATCH /:id/complete`, `GET/PUT /:id/tags`, `GET/POST /:id/subtasks` |
| `/api/subtasks` | `PATCH /:id`, `DELETE /:id` |
| `/api/calendar` | CRUD with `from`/`to` range filtering |
| `/api/goals` | CRUD |
| `/api/learning` | `/paths`, `/courses`, `/sessions`, `/skills` — each CRUD |
| `/api/research` | `/projects`, `/papers`, `/experiments` — each CRUD |
| `/api/notes` | CRUD (content is sanitized in the UI before storage) |
| `/api/focus` | CRUD, `GET /stats` (real daily/weekly totals) |
| `/api/business` | `/clients`, `/transactions` — each CRUD (private, optional) |
| `/api/analytics` | `/summary`, `/productivity`, `/projects`, `/tasks`, `/learning`, `/focus`, `/goals` |
| `/api/reports` | `GET /:type?from&to` — tasks, projects, goals, learning, focus, business, achievements |
| `/api/notifications` | CRUD, `GET /unread-count`, `POST /read-all`, `POST /sync` |
| `/api/achievements` | CRUD, `POST /sync` (from verified events) |
| `/api/search` | `GET ?q=` — cross-resource global search |
| `/api/github` | `GET /repos`, `GET /repo/:owner/:repo`, `GET /repo/:owner/:repo/commits` (optional) |
| `/api/activity` | `GET`, `POST` — activity log |

`GET /health` is public.

## Middleware

- Helmet, CORS restricted to `FRONTEND_URL`, JSON body limit 1 MB, Morgan logging.
- Global rate limit (400 / 15 min) plus write limit (60 / min).
- Zod validation on all request bodies; ids validated as UUIDs.
- Centralized error handler — no stack traces in production.

## GitHub

Only when `GITHUB_TOKEN` is configured server-side. If missing, endpoints return `503 GITHUB_NOT_CONFIGURED`; the rest of the application remains fully functional. Repository URLs on projects remain plain links even without the integration.
