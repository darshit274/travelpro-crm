# TravelPro: Production Stack Design

## Intent and why

TravelPro (formerly "WanderFlow") exists today as a single HTML file
(`index.html`) — a client-side-only UI/UX prototype with fake login and
in-memory mock data, covering 13 screens across three role-based portals
(Admin, Staff/Agent, Customer).

The goal is to turn this into a real production product with a business
model behind it: build it once to a production standard, host a live demo
on a subdomain (e.g. `demo.<domain>.com`) that prospective clients can
click through with realistic seeded data, and — once a travel agency buys
in — fork the codebase into a new deployment customized to that client's
branding and content, running on their own data from day one.

This is not a multi-tenant SaaS product. Each client gets their own
isolated deployment (own database, own auth, own storage). The thing
being sold is a customizable copy of a well-built template, not shared
access to one system.

## Goals

- Replace the prototype's fake login and in-memory JS arrays with a real,
  persisted backend: real auth, real database, real file storage, real
  (if simple) realtime messaging.
- Preserve the three-portal UX already validated in the prototype (same
  pages, same information architecture, same visual language — Tailwind,
  Plus Jakarta Sans, Lucide icons).
- Model the core domain confirmed in conversation: `users`, `bookings`,
  `itinerary_items`, `checkpoints`, `documents`, `messages`, `payments`.
- Make branding and content config-driven (company name, logo, colors,
  contact info) so a client copy can be re-skinned without touching
  business logic or component internals.
- Keep the demo and the sold product on the exact same codebase — the
  demo is just this codebase pointed at a seeded, demo-only backend
  project.
- Leave the data model and stack in a state where an AI trip-planning
  feature can be added later without a redesign.
- Real login everywhere, including the demo: no instant role-preview
  shortcut survives anywhere. The demo ships with three real seeded
  accounts (one per role) that prospects log into the same way a
  client's own staff and customers would.
- Customer accounts are created by staff/admin, not self-signup: a staff
  member creates a booking and the system invites that customer by email
  with a set-password link. There is no public registration page.

## Non-goals (v1)

- Multi-tenant architecture (no `organization_id` scoping baked into every
  table). Confirmed: single tenant per deployment.
- The AI trip-planning feature itself. v1 only needs to not block it.
- A live payment gateway integration (Stripe or otherwise). v1 models
  payment status and amounts in the `payments` table, updated manually by
  staff/admin; wiring a real processor is a per-client follow-up, since
  which gateway a client already uses will vary.
- A generic workflow/plugin engine for deep per-client customization.
  Confirmed: customization is expected to be mostly cosmetic and
  content-level (branding, enabled modules, custom fields), not different
  core workflows per client. Concretely, this means boolean config flags
  that show/hide modules or nav items per client, plus a single flexible
  JSON column (e.g. `custom_fields`) on `bookings`/`users` for whatever
  extra data a given client needs — not an admin-facing dynamic-field
  builder.
- Public customer self-signup (see Goals: accounts are staff-provisioned).
- A bespoke notification system. v1 relies on Supabase Auth's built-in
  transactional emails (invite / set-password / password-reset) only; no
  custom alerting (e.g. "your manager replied," "payment updated") is
  built in v1. This is a call made for scope reasons, not a confirmed
  decision — flag if notifications matter more than that for launch.

## Anti-goals

- Hardcoding "TravelPro" branding, copy, or demo data anywhere inside
  business logic or components such that re-skinning for a client means
  hunting through many files. Branding must live in one config layer.
- Building tenant-scoping "just in case." It isn't needed for the
  confirmed model and would add complexity with no payoff.
- Letting the public demo diverge from what a client actually receives.
  No separate "demo-only" code paths beyond seed data and environment
  configuration. This rules out the prototype's instant role-switch
  convenience — it does not survive into the real product, demo
  included.

## Constraints

- The existing prototype's information architecture is the baseline to
  preserve:
  - **Admin:** Overview, All Ongoing Trips, Customers & Bookings, Trip
    Managers (Staff), Revenue & Reports.
  - **Staff:** My Assigned Trips, Today's Checkpoints, Customer Inbox,
    Vouchers & Tickets.
  - **Customer:** My Active Trip, Daily Itinerary, Tickets & Vouchers, My
    Trip Manager.
- Visual language carries over: Tailwind CSS, Plus Jakarta Sans font,
  Lucide icon set.
- Must support being forked per client without an architectural rewrite —
  this depends on branding/config being centralized from the start.
- Development is on Windows; the project is a fresh git repo with no CI
  or hosting set up yet.

## Approaches considered

**A. Django + Django REST Framework.** Batteries-included: built-in
admin, auth, ORM, migrations. Strong for a CRM-heavy app, but porting the
existing Tailwind/JS prototype means rewriting the UI layer as server
templates or standing up a separate React frontend anyway — most of the
prototype's UI work would be redone rather than reused.

**B. FastAPI + SQLAlchemy.** Lightweight, async-native, best raw
throughput for heavy concurrent/streaming workloads. No built-in admin;
auth, migrations, and permissions are all manual. Not a meaningfully
better fit for AI features than modern TypeScript tooling, and shares
Approach A's problem of not reusing the existing prototype UI.

**C. Next.js (TypeScript) + Supabase — chosen.** The current prototype
is already Tailwind + vanilla JS, so its markup ports close to directly
into React/JSX — this is the only option that reuses most of the UI work
already done. One language (TypeScript) across frontend and backend
keeps a solo/small team able to maintain many divergent client forks.
Supabase provides Postgres, Auth, Storage, and Realtime out of the box,
directly covering the heaviest pieces implied by the confirmed schema
(`users` → Auth, `documents` → Storage, `messages` → Realtime), and its
Table Editor covers the "quick back-office view" role Django admin would
otherwise have played — without the UI-reuse cost of Approach A. Modern
AI tooling (Vercel AI SDK, official Anthropic/OpenAI TypeScript SDKs) is
mature enough that Python brings no real advantage for the planned future
AI trip-planning feature.

Rejected sub-option: NestJS instead of plain Next.js Route Handlers.
NestJS's layered structure is built for larger engineering teams; for a
small team maintaining forked client copies, plain Next.js API routes are
less ceremony for the same job.

Rejected sub-option: self-hosted Postgres instead of Supabase. Would give
more control and no recurring per-client platform cost, but means
building auth, file storage, and realtime messaging by hand for every
client deployment — a worse trade for this business model, where
"spin up a new Supabase project per client" is a cheap, repeatable step.

## Decided (as settled in conversation)

- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS.
- **Backend:** Next.js Route Handlers — no separate Node service for v1.
- **ORM:** Prisma, schema modeled on the seven confirmed tables.
- **Platform:** Supabase (Postgres + Auth + Storage + Realtime).
- **Hosting:** Vercel for the app. The demo runs on a subdomain pointed
  at a demo-only Supabase project seeded with sample data — same code,
  different environment.
- **Per-client delivery:** this repo is the canonical template. Selling
  to a client means cloning it into a new repo, provisioning a new
  Supabase project and a new Vercel project, then customizing
  branding/config and content.
- **Branding/config:** company name, logo, color tokens, and contact
  details live in one config module / environment variables, referenced
  everywhere instead of hardcoded strings.
- **Auth:** Supabase Auth, with a `role` (admin | staff | customer) used
  for access control (route guards plus Postgres row-level security),
  replacing the prototype's fake role-switch login entirely — including
  on the demo, which gets three real seeded accounts instead of an
  instant-switch dropdown.
- **Account creation:** admin creates staff accounts; staff/admin create
  a booking and invite the customer by email (Supabase Auth invite +
  set-password link). No public sign-up surface in v1.
- **Customization mechanism:** per-client differences are expressed as
  (a) boolean feature flags in the branding/config module that show or
  hide modules/nav items, and (b) a single JSON `custom_fields` column on
  `bookings` and `users` for client-specific extra data. No dynamic
  field-builder UI.
- **Messaging:** Supabase Realtime channels per booking, replacing the
  mock `chats` object.
- **Payments:** `payments` table tracks amount/status/gateway reference;
  status updated manually for v1. No live gateway wired in yet — left as
  a clean extension point.
- **AI-readiness:** itinerary and booking data stays in structured,
  well-typed fields so a future AI trip-planner (via the Vercel AI SDK)
  could populate or suggest `itinerary_items` later without a schema
  change.
- **CI (my call):** basic CI on push — lint, type-check, build — is in
  scope for v1 as a baseline for "production standard." Deeper automated
  test coverage beyond that is left to the builder's discretion rather
  than specified here.
- **Fork independence (my call):** once a client repo is cloned from the
  template, it's treated as permanently independent — no mechanism is
  built for backporting later template fixes/features into existing
  client forks. The template stays a single flat Next.js app, not a
  monorepo with shared packages, since there's no shared-package
  consumer to justify that structure.

## What's left to the builder

- Exact Prisma schema (field types, relations, indexes) for all seven
  tables, including fields already implied by the prototype's mock data
  (e.g. staff `region`, `capacity`, `rating`).
- Supabase row-level security policies per table and role.
- Mapping of the prototype's 13 screens to Next.js App Router routes and
  components, including the modal flows (booking inspector/reassign,
  create booking).
- Component breakdown from the single HTML file into reusable React
  components.
- The config/branding module's shape and the list of environment
  variables it reads.
- A seed script producing realistic demo data for the public demo
  environment.
- Deployment setup: Vercel project config, Supabase project
  provisioning steps, and a short runbook for forking a new client
  deployment from the template.
