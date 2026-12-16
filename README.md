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

Supabase's invite emails (sent by `createUserWithRole`) link to `{NEXT_PUBLIC_SITE_URL}/auth/callback`. For that link to complete the code exchange instead of erroring, the Supabase project's **Auth → URL Configuration → Redirect URLs** allowlist must include `{NEXT_PUBLIC_SITE_URL}/auth/callback` (and `http://localhost:3000/auth/callback` for local development).

**Operational requirement — Invite email template:** Supabase does not support PKCE for `auth.admin.inviteUserByEmail`, so the invite email's default link does not produce a `?code=` param at `/auth/callback` — it uses `?token_hash=...&type=invite` instead (the route handles both). This can't be fixed from code: in the Supabase dashboard, under **Auth → Email Templates → Invite user**, the template's link must use

```
{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=invite
```

Note that `type=invite` is a **literal word**, not a template variable — Supabase has no `{{ .Type }}` variable; each email template already corresponds to one fixed type, so it must be hardcoded per template (the "Magic Link" template, for example, would instead hardcode `type=magiclink`). Leaving it as a `{{ .Type }}`-style placeholder renders an empty `type=` param, which silently sends the user to `/login` instead of `/set-password`. The default template link (`{{ .ConfirmationURL }}`) must also be replaced entirely, not left alongside this one.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build (also type-checks) |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint via `next lint` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Run the full Vitest suite, unit and integration tests together |
| `npm run test:unit` | Run only the unit tests (excludes `tests/integration/`) |
| `npm run test:integration` | Run only the integration tests (RLS, live DB) |

## Testing

Unit tests live under `tests/` and use Vitest. The `@/*` import alias resolves to `src/*` in both `tsconfig.json` and `vitest.config.ts`.

RLS integration tests (`tests/integration/`) connect directly to the real Supabase Postgres database via Prisma/`DATABASE_URL` — no Supabase CLI or Docker is needed. They do require a reachable Supabase project with migrations applied and the Supabase env vars in `.env.local` filled in, and they create/delete real rows, so point them at a dev/test project rather than production.

## Health check

`GET /api/health` returns `{ "status": "ok" }` with HTTP 200.

## Demo seed data

`npx prisma db seed` creates three baseline demo accounts for the public demo subdomain, but only when `SEED_DEMO_ACCOUNTS=true` is set in the environment. This is required because `prisma migrate reset` auto-runs this seed script, and without the flag it would otherwise silently plant these known-password accounts into any cloned, per-client deployment's database. Leave `SEED_DEMO_ACCOUNTS` unset (the default in `.env.example`) everywhere except the public demo project.

With the flag set, the script creates:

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
