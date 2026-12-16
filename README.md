# TravelPro

Travel-agency CRM built with Next.js (App Router, TypeScript), Tailwind CSS, Supabase, and Prisma.

## Local setup

Requirements: Node.js 20+ and npm.

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

Environment variables are documented in `.env.example`. Values are left empty there; fill them in `.env.local` (never commit that file).

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build (also type-checks) |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint via `next lint` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Run unit tests once with Vitest |

## Testing

Unit tests live under `tests/` and use Vitest. The `@/*` import alias resolves to `src/*` in both `tsconfig.json` and `vitest.config.ts`.

RLS integration tests (added in a later task) need the Supabase CLI and Docker, since they run against a local Supabase stack. Install Docker Desktop and the Supabase CLI before running them.

## Health check

`GET /api/health` returns `{ "status": "ok" }` with HTTP 200.

## Demo seed data

`npx prisma db seed` creates three baseline demo accounts for the public demo subdomain:

| Email | Name | Role |
| --- | --- | --- |
| `admin@travelpro.demo` | Alex Morgan | admin |
| `staff@travelpro.demo` | Elena Rostova | staff |
| `customer@travelpro.demo` | Sarah Jenkins | customer |

All three accounts use the fixed password `TravelProDemo!23`.

**This password is for the public demo environment only.** It is intentionally
fixed and documented here (instead of going through the normal invite-email
flow) so that anyone can sign in to the demo. **Never reuse it, or this
seeding approach with a hardcoded password, in a real client deployment** —
every other account in this app is provisioned through the invite-email flow
with no known password.

The seed script (`prisma/seed.ts`) is idempotent: if an account's email
already exists in the `users` table, that account is skipped (and logged as
skipped) rather than erroring out or creating a duplicate. Running
`npx prisma db seed` more than once is safe.
