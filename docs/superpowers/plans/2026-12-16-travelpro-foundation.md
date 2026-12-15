# TravelPro Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the TravelPro production app's foundation — database schema, real Supabase Auth login, role-based access control (both at the route level and the database level via RLS), and the three-portal navigation shell — so a user can log in as admin, staff, or customer and land in a correctly-guarded, correctly-navigable portal.

**Architecture:** Next.js (App Router, TypeScript) talks to a single Supabase project for Postgres, Auth, and (later) Storage/Realtime. Prisma owns the schema and typed queries; `@supabase/ssr` owns session/auth plumbing; Postgres Row-Level Security — keyed off a server-controlled `app_metadata.role` JWT claim, never client-editable `user_metadata` — is the authoritative access boundary, with Next.js middleware as a second, UX-level guard.

**Tech Stack:** Next.js 14 (App Router) + TypeScript, Tailwind CSS, Prisma ORM, Supabase (Postgres + Auth), `@supabase/ssr` + `@supabase/supabase-js`, Vitest + React Testing Library, Supabase CLI (local dev via Docker) for RLS integration tests.

**Spec:** `docs/superpowers/specs/2026-12-16-travelpro-production-stack-design.md`

## Global Constraints

- Single tenant per deployment — no `organization_id`/tenant scoping anywhere (confirmed non-goal).
- No demo-only code paths: the login screen has no role-switch/quick-preview affordance, in the demo or in any client build — real credentials only, everywhere.
- No public customer self-signup route. Accounts are created only via the staff/admin invite path.
- Roles are exactly `admin | staff | customer` — no others in v1.
- Branding/company-name/contact info must be read from config (env-backed), never hardcoded in components.
- Visual language: Tailwind CSS, "Plus Jakarta Sans" font, Lucide icon set (matches the existing prototype).
- Exact portal navigation labels (from the spec's Constraints section), used verbatim:
  - **Admin:** Overview, All Ongoing Trips, Customers & Bookings, Trip Managers (Staff), Revenue & Reports.
  - **Staff:** My Assigned Trips, Today's Checkpoints, Customer Inbox, Vouchers & Tickets.
  - **Customer:** My Active Trip, Daily Itinerary, Tickets & Vouchers, My Trip Manager.
- CI runs lint, type-check, and build on every push (decided scope; deeper test coverage beyond what this plan specifies is not required).

## Review Focus

- **Role spoofing via client-editable fields:** a customer must not gain staff/admin access by editing anything client-controllable. RLS and middleware must key off `app_metadata.role` (server-set via the Admin API), never `user_metadata`. Tested in Task 5 and Task 9.
- **Cross-customer data leakage:** customer A must never see customer B's booking (or anything joined through it) via a direct query, even with a valid, unmodified customer session. Tested in Task 5.
- **Unauthenticated access to any portal route:** hitting `/admin/*`, `/staff/*`, or `/customer/*` with no session must redirect to `/login`, not render any layout or data first. Tested in Task 7.
- **Wrong-portal access by an authenticated user:** a logged-in customer hitting `/admin/*` (or staff hitting `/admin/*`) must be redirected to their own portal, not merely hidden-but-reachable. Tested in Task 7.
- **Invite-endpoint privilege escalation:** a non-admin/non-staff caller must not create accounts at all, and staff must not be able to create staff/admin accounts — only admin can, and admin cannot self-serve-create another admin in v1. Tested in Task 9.

---

## File Structure

```
prisma/
  schema.prisma
  seed.ts
supabase/
  migrations/              # RLS policy SQL
src/
  app/
    layout.tsx              # root layout: font, Tailwind, global CSS
    globals.css
    api/
      health/route.ts
      users/invite/route.ts
    login/
      page.tsx
      actions.ts
    (portal)/
      layout.tsx             # shell: sidebar + topbar, role-aware nav
      admin/{overview,trips,customers,staff,reports}/page.tsx
      staff/{my-trips,checkpoints,inbox,vouchers}/page.tsx
      customer/{my-trip,itinerary,wallet,manager}/page.tsx
  components/
    portal-placeholder.tsx
  config/
    nav.ts
    branding.ts
  lib/
    prisma.ts
    supabase/{client.ts,server.ts}
    auth/{roles.ts,admin.ts}
  middleware.ts
tests/
  (mirrors src/ paths)
.github/workflows/ci.yml
.env.example
```

---

### Task 1: Project Scaffold & Health Check

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.mjs`, `tailwind.config.ts`, `postcss.config.js`
- Create: `src/app/layout.tsx`, `src/app/globals.css`
- Create: `src/app/api/health/route.ts`
- Create: `vitest.config.ts`, `.env.example`, `README.md`
- Test: `tests/app/api/health.test.ts`

**Interfaces:**
- Produces: `GET` handler at `src/app/api/health/route.ts` returning `Response` with JSON body `{ status: "ok" }` and HTTP 200.
- Produces: root layout importing Tailwind globals and the "Plus Jakarta Sans" font (via `next/font/google`), applied to `<body>`.

- [ ] **Step 1: Write the failing test**

```ts
// tests/app/api/health.test.ts
import { GET } from "@/app/api/health/route";

test("health check returns ok", async () => {
  const res = await GET();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/app/api/health.test.ts`
Expected: FAIL (module `@/app/api/health/route` not found)

- [ ] **Step 3: Scaffold the Next.js project**

Create the files listed above: `create-next-app`-equivalent config for App Router + TypeScript + Tailwind, a `vitest.config.ts` with the `@/*` path alias matching `tsconfig.json`, and `.env.example` listing (values empty): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DIRECT_URL`, `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_LOGO_URL`, `NEXT_PUBLIC_APP_PRIMARY_COLOR`, `NEXT_PUBLIC_APP_CONTACT_EMAIL`. `package.json` scripts: `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`). Implement `GET()` in the health route per Step 1's test. `README.md` documents local setup, including that RLS integration tests (Task 5) need the Supabase CLI and Docker.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/app/api/health.test.ts`
Expected: PASS

- [ ] **Step 5: Verify the app builds**

Run: `npm run build`
Expected: build succeeds with no type errors.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js app with health check"
```

---

### Task 2: Prisma Schema & Client

**Files:**
- Create: `prisma/schema.prisma`
- Create: `src/lib/prisma.ts`
- Test: `tests/integration/schema.test.ts`

**Interfaces:**
- Produces: `prisma: PrismaClient` singleton exported from `src/lib/prisma.ts`.
- Produces: Prisma models `User`, `Booking`, `ItineraryItem`, `Checkpoint`, `Document`, `Message`, `Payment` and enums `Role` (`admin | staff | customer`), `ItineraryState` (`done | active | upcoming`), `DocumentType` (`flight | hotel | excursion`), all exported from `@prisma/client`.

**Note:** the original pasted schema's `users.password_hash` is dropped — Supabase Auth owns credential storage; our `User.id` is the same UUID as the corresponding `auth.users.id`, set explicitly at creation time (see Task 4), never auto-generated by Prisma.

- [ ] **Step 1: Write the failing test**

```ts
// tests/integration/schema.test.ts
// Requires local Supabase running (see Task 5 setup) and migrations applied.
import { prisma } from "@/lib/prisma";
import { randomUUID } from "crypto";

test("can create a booking linked to a customer and manager", async () => {
  const customer = await prisma.user.create({ data: { id: randomUUID(), name: "Test Customer", email: `c-${Date.now()}@test.com`, role: "customer" } });
  const manager = await prisma.user.create({ data: { id: randomUUID(), name: "Test Staff", email: `s-${Date.now()}@test.com`, role: "staff" } });
  const booking = await prisma.booking.create({
    data: {
      bookingCode: `WF-${Date.now()}`, customerId: customer.id, managerId: manager.id,
      destination: "Bali", packageName: "Test Package",
      startDate: new Date("2027-01-01"), endDate: new Date("2027-01-05"),
      guests: "2 Adults", totalPrice: "1000.00", paymentStatus: "Paid", tripStatus: "Upcoming",
    },
  });
  expect(booking.customerId).toBe(customer.id);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/integration/schema.test.ts`
Expected: FAIL (`schema.prisma` / `@/lib/prisma` not found)

- [ ] **Step 3: Write `prisma/schema.prisma`**

Define the `datasource` (`provider = "postgresql"`, `url = env("DATABASE_URL")`, `directUrl = env("DIRECT_URL")`) and `generator client`. Define the three enums and seven models exactly as named above, snake_case-mapped to the spec's table names via `@@map`/`@map` (`users`, `bookings`, `itinerary_items`, `checkpoints`, `documents`, `messages`, `payments`), with these fields:

- `User`: `id` (`@id @db.Uuid`, no default), `name`, `email` (`@unique`), `role` (`Role`), `phone?`, `avatarUrl?` (`@map("avatar_url")`), `region?`, `status?`, `capacity?` (`Int?`), `rating?` (`Float?`), `customFields?` (`Json? @map("custom_fields")`), `createdAt` (`@default(now())`). Relations: `bookingsAsCustomer Booking[] @relation("CustomerBookings")`, `bookingsAsManager Booking[] @relation("ManagerBookings")`, `checkpoints Checkpoint[]`, `documentsUploaded Document[]`, `messagesSent Message[] @relation("SentMessages")`, `messagesReceived Message[] @relation("ReceivedMessages")`.
- `Booking`: `id` (`@id @default(uuid()) @db.Uuid`), `bookingCode` (`@unique @map("booking_code")`), `customerId`/`customer` (`@relation("CustomerBookings")`), `managerId?`/`manager?` (`@relation("ManagerBookings")`), `destination`, `packageName`, `startDate`, `endDate`, `guests`, `totalPrice` (`Decimal @db.Decimal(10,2)`), `paymentStatus`, `tripStatus`, `customFields?` (`Json?`), `createdAt`. Relations: `itineraryItems ItineraryItem[]`, `checkpoints Checkpoint[]`, `documents Document[]`, `messages Message[]`, `payments Payment[]`.
- `ItineraryItem`: `id`, `bookingId`/`booking`, `dayNumber` (`Int @map("day_number")`), `dateTime` (`@map("date_time")`), `title`, `location`, `notes?`, `state` (`ItineraryState`).
- `Checkpoint`: `id`, `bookingId`/`booking`, `staffId`/`staff` (`@relation(fields:[staffId], references:[id])`), `scheduledTime`, `taskDescription`, `isCompleted` (`@default(false)`).
- `Document`: `id`, `bookingId`/`booking`, `type` (`DocumentType`), `title`, `fileUrl` (`@map("file_url")`), `uploadedBy`/`uploader` (`@relation(fields:[uploadedBy], references:[id])`), `createdAt`.
- `Message`: `id`, `bookingId`/`booking`, `senderId`/`sender` (`@relation("SentMessages")`), `receiverId`/`receiver` (`@relation("ReceivedMessages")`), `messageText`, `isRead` (`@default(false)`), `createdAt`.
- `Payment`: `id`, `bookingId`/`booking`, `amount` (`Decimal @db.Decimal(10,2)`), `currency` (`@default("USD")`), `gatewayTxnId?`, `status`, `paidAt?`.

Write `src/lib/prisma.ts` exporting a singleton `PrismaClient` (standard Next.js dev-hot-reload-safe pattern: cache on `globalThis` outside production).

- [ ] **Step 4: Apply the migration against local Supabase**

Run: `supabase start` (requires Docker Desktop — first run only), then `npx prisma migrate dev --name init`

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/integration/schema.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add Prisma schema for core domain"
```

---

### Task 3: Supabase Client Factories & Role Helpers

**Files:**
- Create: `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`
- Create: `src/lib/auth/roles.ts`
- Test: `tests/lib/auth/roles.test.ts`

**Interfaces:**
- Produces: `createBrowserClient(): SupabaseClient` in `src/lib/supabase/client.ts`.
- Produces: `createServerSupabaseClient(): Promise<SupabaseClient>` in `src/lib/supabase/server.ts` (reads/writes auth cookies via `next/headers`, per `@supabase/ssr`).
- Produces, in `src/lib/auth/roles.ts`: `type UserRole = "admin" | "staff" | "customer"`; `ROLE_HOME_PATH: Record<UserRole, string>` = `{ admin: "/admin/overview", staff: "/staff/my-trips", customer: "/customer/my-trip" }`; `getSessionRole(supabase: SupabaseClient): Promise<UserRole | null>` — reads the current session's `app_metadata.role`, returns `null` if unauthenticated or the claim is missing/invalid.

- [ ] **Step 1: Write the failing test**

```ts
// tests/lib/auth/roles.test.ts
import { getSessionRole, ROLE_HOME_PATH } from "@/lib/auth/roles";

test("getSessionRole reads app_metadata.role, ignoring user_metadata", async () => {
  const fakeClient = {
    auth: {
      getUser: async () => ({
        data: { user: { app_metadata: { role: "staff" }, user_metadata: { role: "admin" } } },
      }),
    },
  } as any;
  expect(await getSessionRole(fakeClient)).toBe("staff");
});

test("getSessionRole returns null when unauthenticated", async () => {
  const fakeClient = { auth: { getUser: async () => ({ data: { user: null } }) } } as any;
  expect(await getSessionRole(fakeClient)).toBeNull();
});

test("ROLE_HOME_PATH covers all three roles", () => {
  expect(ROLE_HOME_PATH).toEqual({ admin: "/admin/overview", staff: "/staff/my-trips", customer: "/customer/my-trip" });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/lib/auth/roles.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement the clients and role helpers**

`createBrowserClient` wraps `@supabase/supabase-js`'s `createClient` with `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY`. `createServerSupabaseClient` wraps `@supabase/ssr`'s `createServerClient`, wired to the Next.js `cookies()` store. `getSessionRole` must read `user.app_metadata.role` only — never `user.user_metadata` — exactly per the Review Focus item on role spoofing.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/lib/auth/roles.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add Supabase client factories and role helpers"
```

---

### Task 4: Admin User-Creation Utility

**Files:**
- Create: `src/lib/auth/admin.ts`
- Test: `tests/integration/admin.test.ts`

**Interfaces:**
- Consumes: `prisma` (Task 2), a service-role Supabase client created inline with `SUPABASE_SERVICE_ROLE_KEY`.
- Produces: `createUserWithRole(params: { email: string; name: string; role: UserRole; password?: string }): Promise<{ id: string }>` in `src/lib/auth/admin.ts`. Two paths, chosen by whether `password` is given: (a) **`password` provided** — `auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { role: params.role } })`, which sets a real, immediately-usable password and sends no email. Used by test/seed callers that need to sign in deterministically. (b) **`password` omitted** — `auth.admin.inviteUserByEmail(email, { data: { app_metadata: { role: params.role } } })` (or the equivalent call that sets `app_metadata` on invite), which sends Supabase's real invite/set-password email and leaves the recipient to set their own password. Used by the real staff/admin invite flow (Task 9). Either path then creates the matching `users` row via `prisma.user.create` using the same `id`. Throws if either step fails (does not leave a half-created account — on `users` row failure, delete the just-created auth user).

- [ ] **Step 1: Write the failing test**

```ts
// tests/integration/admin.test.ts
import { createUserWithRole } from "@/lib/auth/admin";
import { prisma } from "@/lib/prisma";

test("creates an auth user and a matching profile row with correct role metadata", async () => {
  const email = `admin-util-${Date.now()}@test.com`;
  const { id } = await createUserWithRole({ email, name: "Test User", role: "staff", password: "TestPassword!23" });
  const profile = await prisma.user.findUniqueOrThrow({ where: { id } });
  expect(profile.role).toBe("staff");
  expect(profile.email).toBe(email);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/integration/admin.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement `createUserWithRole`**

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/integration/admin.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add admin user-creation utility"
```

---

### Task 5: Row-Level Security Policies

**Files:**
- Create: `prisma/migrations/<timestamp>_rls_policies/migration.sql` (generate via `npx prisma migrate dev --create-only --name rls_policies`, then fill in its SQL)
- Modify: `package.json` (add `test:integration` script)
- Test: `tests/integration/rls.test.ts`

**Interfaces:**
- Consumes: `createUserWithRole` (Task 4), `prisma` (Task 2), `createBrowserClient` (Task 3).
- Produces: RLS enabled and enforced on all seven tables, keyed off `(auth.jwt() -> 'app_metadata' ->> 'role')`.

This is the authoritative security boundary — pin the policy logic exactly:

```sql
-- users: self-read/update; staff+admin can read all; no client-side insert/delete (service role only)
alter table users enable row level security;
create policy users_select on users for select using (
  auth.uid() = id or (auth.jwt() -> 'app_metadata' ->> 'role') in ('admin', 'staff')
);
create policy users_update_self on users for update using (auth.uid() = id);

-- bookings: admin sees all; staff sees bookings where they are manager_id; customer sees own bookings
alter table bookings enable row level security;
create policy bookings_select on bookings for select using (
  (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'staff' and manager_id = auth.uid())
  or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'customer' and customer_id = auth.uid())
);

-- itinerary_items, checkpoints, documents, payments: same visibility as their parent booking
-- (join through booking_id to bookings, reusing the bookings_select predicate)
-- messages: visibility additionally allows sender_id = auth.uid() or receiver_id = auth.uid()
```

Write the equivalent `select` policy (joining through `booking_id` to `bookings`, re-expressing the same three-way predicate against the parent booking's `customer_id`/`manager_id`) for `itinerary_items`, `checkpoints`, `documents`, and `payments`. For `checkpoints`, additionally allow `staff_id = auth.uid()`. For `messages`, use the same join-through-booking predicate but additionally allow `sender_id = auth.uid() or receiver_id = auth.uid()`. Admin/staff-only `insert`/`update` policies on `bookings` (staff limited to rows where they are or will be `manager_id`) — no policy is needed for `insert`/`update`/`delete` on tables only ever written server-side with the service role (document uploads, payment status changes are staff/admin actions through the app's own authorization, not raw client writes).

- [ ] **Step 1: Write the failing test**

```ts
// tests/integration/rls.test.ts
// Creates 3 throwaway users + 1 booking via Prisma (service role, bypasses RLS),
// signs in as each via the anon client, and asserts visibility.
import { createUserWithRole } from "@/lib/auth/admin";
import { createBrowserClient } from "@/lib/supabase/client";
import { prisma } from "@/lib/prisma";

const TEST_PASSWORD = "RlsTestPassword!23";

test("a customer cannot read another customer's booking", async () => {
  const emailA = `cust-a-${Date.now()}@test.com`;
  const a = await createUserWithRole({ email: emailA, name: "A", role: "customer", password: TEST_PASSWORD });
  const b = await createUserWithRole({ email: `cust-b-${Date.now()}@test.com`, name: "B", role: "customer", password: TEST_PASSWORD });
  const bookingB = await prisma.booking.create({ data: { bookingCode: `WF-${Date.now()}`, customerId: b.id, destination: "X", packageName: "Y", startDate: new Date(), endDate: new Date(), guests: "1", totalPrice: "100", paymentStatus: "Paid", tripStatus: "Upcoming" } });

  const client = createBrowserClient();
  await client.auth.signInWithPassword({ email: emailA, password: TEST_PASSWORD });
  const { data } = await client.from("bookings").select("*").eq("id", bookingB.id);
  expect(data).toEqual([]);
});

test("a customer with tampered user_metadata still cannot read staff-only rows", async () => { /* same pattern, asserting app_metadata (not user_metadata) governs access */ });
test("staff can read a booking where they are manager_id but not one where they aren't", async () => { /* ... */ });
test("admin can read all bookings", async () => { /* ... */ });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/integration/rls.test.ts`
Expected: FAIL (migration not applied yet / policies absent)

- [ ] **Step 3: Write and apply the migration**

Run: `npx prisma migrate dev --create-only --name rls_policies` to scaffold an empty migration file, fill in the SQL per above into the generated `migration.sql`, then `npx prisma migrate dev` to apply it against the real database (same direct-connection approach Task 2 used — no local Supabase stack/Docker needed).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/integration/rls.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add row-level security policies for all core tables"
```

---

### Task 6: Branding/Config Module

**Files:**
- Create: `src/config/branding.ts`
- Test: `tests/config/branding.test.ts`

**Interfaces:**
- Produces: `branding: { appName: string; logoUrl: string | null; primaryColor: string; contactEmail: string }` exported from `src/config/branding.ts`, read from `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_LOGO_URL`, `NEXT_PUBLIC_APP_PRIMARY_COLOR`, `NEXT_PUBLIC_APP_CONTACT_EMAIL`, with defaults `"TravelPro"`, `null`, `"#0284c7"` (Tailwind `sky-600`), `"support@travelpro.com"` respectively when a variable is unset.

- [ ] **Step 1: Write the failing test**

```ts
// tests/config/branding.test.ts
test("falls back to TravelPro defaults when env vars are unset", async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_NAME", "");
  const { branding } = await import("@/config/branding");
  expect(branding.appName).toBe("TravelPro");
});

test("reads overrides from env vars when set", async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_NAME", "Acme Travel");
  vi.resetModules();
  const { branding } = await import("@/config/branding");
  expect(branding.appName).toBe("Acme Travel");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/config/branding.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement `branding`**

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/config/branding.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add branding config module"
```

---

### Task 7: Real Login Page & Role-Based Route Middleware

**Files:**
- Create: `src/app/login/page.tsx`, `src/app/login/actions.ts`
- Create: `src/middleware.ts`
- Test: `tests/app/login/actions.test.ts`, `tests/middleware.test.ts`

**Interfaces:**
- Consumes: `createServerSupabaseClient` (Task 3), `getSessionRole`/`ROLE_HOME_PATH` (Task 3), `branding` (Task 6).
- Produces: server action `signIn(formData: FormData): Promise<{ error: string } | never>` in `src/app/login/actions.ts` — calls `signInWithPassword({ email, password })`, and on success calls `redirect(ROLE_HOME_PATH[role])`; on failure returns `{ error: "Invalid email or password." }` without redirecting.
- Produces: `middleware(request: NextRequest): Promise<NextResponse>` default export in `src/middleware.ts`, with `export const config = { matcher: ["/admin/:path*", "/staff/:path*", "/customer/:path*", "/login"] }`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/app/login/actions.test.ts
test("signIn redirects to the role's home path on success", async () => { /* mock supabase server client to return role "customer"; assert redirect("/customer/my-trip") was called */ });
test("signIn returns an error and does not redirect on bad credentials", async () => { /* mock signInWithPassword to return an error; assert { error: "Invalid email or password." }, no redirect */ });

// tests/middleware.test.ts
test("unauthenticated request to /admin/overview redirects to /login", async () => { /* ... */ });
test("customer session hitting /admin/overview redirects to /customer/my-trip (not /login)", async () => { /* ... */ });
test("staff session hitting /staff/my-trips is allowed through", async () => { /* ... */ });
test("authenticated session hitting /login redirects to that role's home path", async () => { /* ... */ });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/login/actions.test.ts tests/middleware.test.ts`
Expected: FAIL (modules not found)

- [ ] **Step 3: Implement the login page, server action, and middleware**

Login page: email + password fields only — no role tabs, no quick-switch dropdown, no pre-filled demo credentials (this is a direct regression test against the design doc's anti-goal). Use `branding.appName`/`branding.logoUrl` for the page header. Middleware: resolve the session role via `getSessionRole`; unauthenticated + portal route → redirect `/login`; authenticated + wrong-portal route → redirect to `ROLE_HOME_PATH[role]`; authenticated + `/login` → redirect to `ROLE_HOME_PATH[role]`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/login/actions.test.ts tests/middleware.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add real login and role-based route middleware"
```

---

### Task 8: Portal Shell Layout & Navigation

**Files:**
- Create: `src/config/nav.ts`
- Create: `src/components/portal-placeholder.tsx`
- Create: `src/app/(portal)/layout.tsx`
- Create: 13 page files per the File Structure section (admin: overview/trips/customers/staff/reports; staff: my-trips/checkpoints/inbox/vouchers; customer: my-trip/itinerary/wallet/manager)
- Test: `tests/app/portal-layout.test.ts`

**Interfaces:**
- Consumes: `UserRole`, `getSessionRole`, `ROLE_HOME_PATH` (Task 3), `branding` (Task 6).
- Produces: `navConfig: Record<UserRole, { badge: string; pages: { id: string; label: string; href: string; icon: string }[] }>` from `src/config/nav.ts`, whose first page's `href` per role equals `ROLE_HOME_PATH[role]` exactly (consistency constraint with Task 7).
- Produces: `PortalPlaceholder({ title }: { title: string }): JSX.Element` from `src/components/portal-placeholder.tsx`, rendering the given title and a "Coming soon" note — used by all 13 page files until Plans 2–4 replace them with real content.

- [ ] **Step 1: Write the failing test**

```ts
// tests/app/portal-layout.test.ts
import { navConfig } from "@/config/nav";
import { ROLE_HOME_PATH } from "@/lib/auth/roles";

test("each role's nav labels match the spec exactly", () => {
  expect(navConfig.admin.pages.map(p => p.label)).toEqual([
    "Overview", "All Ongoing Trips", "Customers & Bookings", "Trip Managers (Staff)", "Revenue & Reports",
  ]);
  expect(navConfig.staff.pages.map(p => p.label)).toEqual([
    "My Assigned Trips", "Today's Checkpoints", "Customer Inbox", "Vouchers & Tickets",
  ]);
  expect(navConfig.customer.pages.map(p => p.label)).toEqual([
    "My Active Trip", "Daily Itinerary", "Tickets & Vouchers", "My Trip Manager",
  ]);
});

test("each role's first nav page href matches ROLE_HOME_PATH", () => {
  (["admin", "staff", "customer"] as const).forEach((role) => {
    expect(navConfig[role].pages[0].href).toBe(ROLE_HOME_PATH[role]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/app/portal-layout.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement `navConfig`, `PortalPlaceholder`, the shared layout, and all 13 page files**

Shell layout renders sidebar (logo + `branding.appName`, nav from `navConfig[role].pages`, current-user name/role footer from the real session) and topbar (page title from the active route), replacing the prototype's static mock-data footer with real session data. Each of the 13 page files is a thin wrapper: `export default function Page() { return <PortalPlaceholder title="..." />; }`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/app/portal-layout.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add portal shell layout and role-based navigation"
```

---

### Task 9: Invite API Route

**Files:**
- Create: `src/app/api/users/invite/route.ts`
- Test: `tests/app/api/users/invite.test.ts`

**Interfaces:**
- Consumes: `getSessionRole` (Task 3), `createUserWithRole` (Task 4) — called WITHOUT `password` (the invite-email path: `inviteUserByEmail`), since this is the real staff/admin-provisioned account flow and the recipient must set their own password via the emailed link.
- Produces: `POST(request: Request): Promise<Response>` at `src/app/api/users/invite/route.ts`. Body: `{ email: string; name: string; role: "staff" | "customer" }`. Authorization: unauthenticated → 401; caller role `customer` → 403; caller role `staff` inviting anything other than `"customer"` → 403; caller role `staff` inviting `"customer"` → 201; caller role `admin` inviting `"staff"` or `"customer"` → 201; caller role `admin` inviting `"admin"` → 403 (admin accounts are not self-serve-created in v1).

- [ ] **Step 1: Write the failing tests**

```ts
// tests/app/api/users/invite.test.ts
test("unauthenticated caller gets 401", async () => { /* ... */ });
test("customer caller gets 403", async () => { /* ... */ });
test("staff inviting role=staff gets 403", async () => { /* ... */ });
test("staff inviting role=customer gets 201", async () => { /* ... */ });
test("admin inviting role=staff gets 201", async () => { /* ... */ });
test("admin inviting role=admin gets 403", async () => { /* ... */ });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/api/users/invite.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement the route handler**

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/api/users/invite.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add staff/admin-provisioned invite endpoint"
```

---

### Task 10: Demo Seed Script

**Files:**
- Create: `prisma/seed.ts`
- Modify: `package.json` (add `prisma.seed` config), `README.md` (document the fixed demo password)
- Test: `tests/integration/seed.test.ts`

**Interfaces:**
- Consumes: `createUserWithRole` (Task 4) — called with `password: "TravelProDemo!23"` for each of the three accounts (the `password`-provided path, so each account is immediately usable with a known password — no invite email).
- Produces: running `npx prisma db seed` creates exactly three accounts: `admin@travelpro.demo` (role `admin`, name "Alex Morgan"), `staff@travelpro.demo` (role `staff`, name "Elena Rostova"), `customer@travelpro.demo` (role `customer`, name "Sarah Jenkins"), each with a fixed demo password documented in `README.md` (`TravelProDemo!23`, flagged there as demo-only, never reused in a client deployment).

- [ ] **Step 1: Write the failing test**

```ts
// tests/integration/seed.test.ts
import { prisma } from "@/lib/prisma";

test("seeding creates the three demo accounts with correct roles", async () => {
  const admin = await prisma.user.findUnique({ where: { email: "admin@travelpro.demo" } });
  const staff = await prisma.user.findUnique({ where: { email: "staff@travelpro.demo" } });
  const customer = await prisma.user.findUnique({ where: { email: "customer@travelpro.demo" } });
  expect(admin?.role).toBe("admin");
  expect(staff?.role).toBe("staff");
  expect(customer?.role).toBe("customer");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/integration/seed.test.ts`
Expected: FAIL (no seeded rows yet)

- [ ] **Step 3: Implement `prisma/seed.ts` and run it**

Run: `npx prisma db seed`

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/integration/seed.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add demo seed script for three baseline accounts"
```

---

### Task 11: CI Workflow

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- None (terminal task; no other task depends on this one).

- [ ] **Step 1: Write `.github/workflows/ci.yml`**

On `push` and `pull_request`: checkout, set up Node, `npm ci`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test` (unit tests only — integration tests that need local Supabase are not run in this CI job, per the plan's scope).

- [ ] **Step 2: Verify the same commands pass locally**

Run: `npm run lint && npm run typecheck && npm run build && npm run test`
Expected: all succeed

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "chore: add CI workflow for lint, typecheck, build, and test"
```
