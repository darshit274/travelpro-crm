# TravelPro Admin Portal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the five Admin placeholder pages with real, Prisma-backed pages (Overview, All Ongoing Trips, Customers & Bookings, Trip Managers, Revenue & Reports), the booking-create/reassign/detail flows they need, and the invite-accept/set-password flow those flows depend on.

**Architecture:** Server Components fetch via Prisma and pass data into thin Client Components that own local UI state (modal open/closed, selected booking) — the same split `(portal)/layout.tsx` → `PortalShell` already established. All mutations are Server Actions in one file per concern, calling Prisma directly (never a browser-side Supabase write to `bookings`/`users`). Staff invites reuse the existing `/api/users/invite` route via a same-origin client fetch rather than duplicating its authorization matrix.

**Tech Stack:** Next.js 14 (App Router), TypeScript, Tailwind CSS, Prisma 6.19.3, Supabase (Postgres/Auth), Vitest.

**Spec:** docs/superpowers/specs/2026-12-16-travelpro-admin-portal-design.md (and the Foundation spec it builds on: docs/superpowers/specs/2026-12-16-travelpro-production-stack-design.md)

## Global Constraints

- The five admin routes already exist and must not be renamed or moved: `/admin/overview`, `/admin/trips`, `/admin/customers`, `/admin/staff`, `/admin/reports`.
- `branding.appName`/`branding.primaryColor` (`src/config/branding.ts`) must be used for app identity and nav/button accent color — never hardcode "TravelPro" or a brand-identity color. This does **not** apply to booking/payment status badges (In Progress, Pending, etc.) — those use ordinary semantic Tailwind colors, same as the prototype, unrelated to per-client branding.
- All new account creation goes through `createUserWithRole` (`src/lib/auth/admin.ts`) — never a duplicate Supabase Admin API call.
- Staff invites from the Trip Managers page call the existing `POST /api/users/invite` route directly via client-side `fetch` — never reimplement its authorization matrix elsewhere.
- Every booking mutation (create, reassign) is a Server Action using Prisma directly — never a direct browser-side Supabase write to `bookings` or `users`.
- `tripStatus` is exactly one of `"Upcoming"`, `"Boarding Soon"`, `"In Progress"`. `paymentStatus` is exactly one of `"Paid in Full"`, `"Partially Paid"`, `"Pending"`. Used consistently in seed data, UI filters, and badge-color mapping.
- Revenue figures (YTD Revenue, Average Booking Value) include only bookings whose `paymentStatus` is `"Paid in Full"` or `"Partially Paid"`; `"Pending"` bookings are excluded.
- New `/auth/callback` and `/set-password` routes stay outside `src/middleware.ts`'s matcher (`/admin`, `/staff`, `/customer`, `/login` only) — do not add them to it.
- A newly invited staff account gets `capacity: 5`, `status: "Online"`, `region: null`, `rating: null`. No task in this plan builds a UI to edit these afterward.
- A checkpoint counts as "urgent" (Overview KPI) when `isCompleted = false` and `scheduledTime` is at most 24 hours from now — this includes overdue checkpoints (`scheduledTime` in the past), not just upcoming ones, since nothing in this plan ever sets `isCompleted = true` (that's the Staff portal's job, a later plan), and a checkpoint that's actually overdue is more urgent, not less.

## Review Focus

- A non-admin (staff or customer) calling an admin Server Action directly (not through the UI) must get an error, not a silent success — Task 3's own tests must cover this per action, not just hide the button in the UI.
- Creating a booking for an email that already belongs to a **staff or admin** account (not a customer) must error cleanly, not silently attach a booking to the wrong kind of account.
- Reassigning a booking to a `managerId` that isn't an existing staff user must error, not silently write a dangling/invalid `managerId`.
- Visiting the invite-accept link twice, or after the account is already `active`, must not crash or corrupt state — `/set-password` doesn't gate on `accountStatus`, so a second visit just harmlessly re-sets the password.
- Revenue/KPI queries against zero bookings (a brand-new, unseeded deployment) must render `$0`/empty states, not throw or show `NaN`/`Infinity`.

---

### Task 1: Account status field, invite defaults, and login flip

**Files:**
- Modify: `prisma/schema.prisma` (add `AccountStatus` enum and `User.accountStatus` field)
- Create: `prisma/migrations/<timestamp>_add_account_status/migration.sql`
- Modify: `src/lib/auth/admin.ts:createUserWithRole` (set `accountStatus` explicitly)
- Create: `src/lib/auth/account-status.ts`
- Modify: `src/app/login/actions.ts:signIn` (defensive flip)
- Test: `tests/lib/auth/account-status.test.ts`
- Test: `tests/app/login/actions.test.ts` (add one case)

**Interfaces:**
- Produces: `markAccountActive(userId: string): Promise<void>` from `src/lib/auth/account-status.ts` — updates `prisma.user` setting `accountStatus: "active"`, scoped with `where: { id: userId, accountStatus: "invited" }` so it's a no-op (not an error) when already active. Later tasks (Task 2's `/set-password` action) call this directly.
- Produces: `User.accountStatus: "invited" | "active"` on the Prisma model, selectable by any later query (`prisma.user.findUnique({ select: { accountStatus: true } })`, etc.) — Task 4's `getBookingDetail` and Task 9's seed data both read/set this.
- Consumes: `createUserWithRole(params): Promise<{id: string}>` (existing, from Task 4 of the Foundation plan) — this task only changes its internals, not its signature.

- [ ] **Step 1: Add the schema field**

In `prisma/schema.prisma`, add:

```prisma
enum AccountStatus {
  invited
  active
}
```

and on `model User`, add `accountStatus AccountStatus @default(invited) @map("account_status")`.

- [ ] **Step 2: Create and apply the migration**

Run: `npx prisma migrate dev --name add_account_status`
Expected: a new migration directory is created and applied to the real Supabase database without error; `npx prisma generate` runs automatically as part of this.

- [ ] **Step 3: Write the failing test for `markAccountActive`**

```ts
// tests/lib/auth/account-status.test.ts
test("markAccountActive sets accountStatus to active for an invited user", async () => {
  // create a real invited user via createUserWithRole (no password), call
  // markAccountActive(id), then re-read via prisma and assert
  // accountStatus === "active". Clean up the created row/auth user after.
});

test("markAccountActive is a harmless no-op on an already-active user", async () => {
  // create a real active user via createUserWithRole (with password),
  // call markAccountActive(id) twice, assert no error and the row is
  // still accountStatus === "active" both times. Clean up afterward.
});
```

This is a live-DB integration test (same pattern as `tests/integration/admin.test.ts`) — place it under `tests/integration/account-status.test.ts` instead, so it's excluded from the unit-only CI run (`test:unit`) the same way the rest of the live-DB suite is.

- [ ] **Step 4: Run test to verify it fails**

Run: `npm run test:integration -- account-status`
Expected: FAIL — `markAccountActive` is not defined yet.

- [ ] **Step 5: Implement `markAccountActive` in `src/lib/auth/account-status.ts`**

```ts
export async function markAccountActive(userId: string): Promise<void>
```

Uses `prisma.user.updateMany` (not `update`, since the `where` clause includes a non-unique-key condition) with `where: { id: userId, accountStatus: "invited" }, data: { accountStatus: "active" }`. No error if zero rows match.

- [ ] **Step 6: Set `accountStatus` explicitly in `createUserWithRole`**

In the existing `prisma.user.create` call in `src/lib/auth/admin.ts`, add `accountStatus: params.password ? "active" : "invited"` to the `data` object. This is independent of the schema's `@default(invited)` — the password path must start `active` since there's no accept-step for it.

- [ ] **Step 7: Run test to verify it passes**

Run: `npm run test:integration -- account-status`
Expected: PASS (both tests)

- [ ] **Step 8: Add the defensive flip to `signIn`**

In `src/app/login/actions.ts`, after `getSessionRole` returns a valid `role` (and before the final `redirect(ROLE_HOME_PATH[role])`), call `await markAccountActive(user.id)` — note `signInWithPassword`'s response or `supabase.auth.getUser()` is needed to get the user's `id`; reuse the already-available session from the `signInWithPassword` call's returned data rather than making a second Supabase call. Import `markAccountActive` from `@/lib/auth/account-status`.

This is a defensive backstop, not the primary path — see the task's own note below on why.

**Note for the implementer:** an invited user cannot normally call `signIn` successfully at all before they've been through Task 2's `/set-password` flow (they have no password yet), so this flip is realistically dead code for the normal path and exists only to cover an edge case (e.g. an operator manually sets a password through the Supabase dashboard instead of the invite-accept flow). Task 2's `/set-password` action is the primary place this flip actually fires.

- [ ] **Step 9: Write the test for the flip**

Add to `tests/app/login/actions.test.ts`:

```ts
test("signIn flips accountStatus to active on successful login", async () => {
  // mock markAccountActive, assert it's called with the signed-in user's id
  // once signInWithPassword + getSessionRole both succeed
});
```

Mock `@/lib/auth/account-status` the same way the file already mocks `@/lib/auth/roles` (see existing `getSessionRoleMock` pattern in this file).

- [ ] **Step 10: Run test to verify it passes**

Run: `npm run test:unit -- actions.test`
Expected: PASS

- [ ] **Step 11: Commit**

```bash
git add prisma/schema.prisma prisma/migrations src/lib/auth/admin.ts src/lib/auth/account-status.ts src/app/login/actions.ts tests/
git commit -m "feat: add account status field with invite-flip tracking"
```

---

### Task 2: Invite-accept flow (`/auth/callback` + `/set-password`)

**Files:**
- Modify: `.env.example` (add `NEXT_PUBLIC_SITE_URL=`)
- Modify: `src/lib/auth/admin.ts:createUserWithRole` (wire `redirectTo` into `inviteUserByEmail`)
- Create: `src/app/auth/callback/route.ts`
- Create: `src/app/set-password/page.tsx`
- Create: `src/app/set-password/actions.ts`
- Modify: `README.md` (document the Supabase redirect-URL allowlist requirement)
- Test: `tests/app/auth/callback.test.ts`
- Test: `tests/app/set-password/actions.test.ts`

**Interfaces:**
- Consumes: `markAccountActive(userId: string): Promise<void>` from Task 1.
- Consumes: `createServerSupabaseClient(): Promise<SupabaseClient>` (existing, Foundation Task 3).
- Consumes: `getSessionRole`, `ROLE_HOME_PATH` (existing, Foundation Task 3).
- Produces: nothing further tasks in this plan consume directly — this closes a standalone user-facing flow.

- [ ] **Step 1: Add the site-URL env var**

In `.env.example`, add `NEXT_PUBLIC_SITE_URL=` on its own line, grouped with the other `NEXT_PUBLIC_APP_*` vars. In local `.env`, set it to `http://localhost:3000`.

- [ ] **Step 2: Wire `redirectTo` into the invite call**

In `src/lib/auth/admin.ts`, change the `inviteUserByEmail` call to:

```ts
supabaseAdmin.auth.admin.inviteUserByEmail(params.email, {
  redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`,
})
```

- [ ] **Step 3: Write the failing test for the callback route**

```ts
// tests/app/auth/callback.test.ts
test("exchanges the code for a session and redirects to /set-password", async () => {
  // mock createServerSupabaseClient to return an object whose
  // auth.exchangeCodeForSession resolves { data: {}, error: null };
  // call GET with a request URL including ?code=abc; assert the response
  // is a redirect to "/set-password"
});

test("redirects to /login with no code exchange attempted when there's no code param", async () => {
  // call GET with no ?code=; assert exchangeCodeForSession was never
  // called and the response redirects to "/login"
});

test("redirects to /login when the code exchange fails", async () => {
  // mock exchangeCodeForSession to resolve { data: {}, error: {...} };
  // assert the response redirects to "/login"
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npm run test:unit -- callback.test`
Expected: FAIL — the route doesn't exist yet.

- [ ] **Step 5: Implement `src/app/auth/callback/route.ts`**

```ts
export async function GET(request: Request): Promise<Response>
```

Reads `code` from the request URL's search params. If absent, redirects to `/login`. If present, gets a Supabase client via `createServerSupabaseClient()` and calls `exchangeCodeForSession(code)`; on error, redirects to `/login`; on success, redirects to `/set-password`. Follow the existing route-handler pattern in `src/app/api/users/invite/route.ts` for how this codebase builds a Route Handler.

- [ ] **Step 6: Run test to verify it passes**

Run: `npm run test:unit -- callback.test`
Expected: PASS

- [ ] **Step 7: Write the failing test for the set-password Server Action**

```ts
// tests/app/set-password/actions.test.ts
test("setPassword updates the password, flips accountStatus, and redirects home", async () => {
  // mock updateUser to resolve { error: null }; mock getSessionRole to
  // resolve "customer"; mock markAccountActive; assert redirect was
  // called with "/customer/my-trip" and markAccountActive was called
  // with the session user's id
});

test("setPassword returns an error and does not redirect when updateUser fails", async () => {
  // mock updateUser to resolve { error: { message: "..." } }; assert the
  // returned value is { error: <string> } and redirect was not called
});

test("setPassword succeeds the same way on a second call, after the account is already active", async () => {
  // mock getSessionRole to resolve "customer" same as the first test;
  // call setPassword twice in a row; assert both calls redirect to
  // "/customer/my-trip" and markAccountActive is called both times
  // (its own no-op-when-already-active behavior is Task 1's job to
  // guarantee harmlessness — this test only proves setPassword's own
  // logic doesn't branch on or get confused by accountStatus)
});
```

- [ ] **Step 8: Run test to verify it fails**

Run: `npm run test:unit -- set-password`
Expected: FAIL — the action doesn't exist yet.

- [ ] **Step 9: Implement `setPassword` in `src/app/set-password/actions.ts`**

```ts
export async function setPassword(formData: FormData): Promise<{ error: string } | never>
```

Reads `password` from `formData`. Calls `supabase.auth.updateUser({ password })`. On error, returns `{ error: "Could not set password. Try again." }`. On success, reads the session user's id and role (`getSessionRole`), calls `markAccountActive(userId)`, then `redirect(ROLE_HOME_PATH[role])`. If `role` is somehow null here, return `{ error: "Something went wrong. Contact support." }` instead of redirecting — this account has a session but no resolvable role, which shouldn't normally happen but must not crash.

- [ ] **Step 10: Run test to verify it passes**

Run: `npm run test:unit -- set-password`
Expected: PASS

- [ ] **Step 11: Implement `src/app/set-password/page.tsx`**

Server Component. Calls `createServerSupabaseClient()` and `supabase.auth.getUser()`; if no user, `redirect("/login")` (same defensive pattern as `(portal)/layout.tsx`). Renders a plain form (password + confirm-password inputs, submit button) with `action={setPassword}`, matching the login page's visual style (plain Tailwind form, `branding.appName` in a heading — no role selector, consistent with this plan's anti-goals). Confirm-password mismatch is checked client-side only (a small `"use client"` wrapper around the form, or inline `onSubmit` validation) — this is a UX nicety, not a security boundary, so a mismatch there is not a test-worthy server-side case.

- [ ] **Step 12: Document the Supabase redirect-URL requirement**

In `README.md`, add a short note under wherever Supabase setup is already documented: the project's Auth → URL Configuration → Redirect URLs must include `{NEXT_PUBLIC_SITE_URL}/auth/callback` (and `http://localhost:3000/auth/callback` for local development) or invite links will fail to complete the code exchange.

- [ ] **Step 13: Commit**

```bash
git add .env.example src/lib/auth/admin.ts src/app/auth/callback src/app/set-password README.md tests/
git commit -m "feat: add invite-accept and set-password flow"
```

---

### Task 3: Admin booking Server Actions

**Files:**
- Create: `src/app/(portal)/admin/actions.ts`
- Test: `tests/app/admin/actions.test.ts`

**Interfaces:**
- Consumes: `createUserWithRole` (`src/lib/auth/admin.ts`), `getSessionRole` (`src/lib/auth/roles.ts`), `createServerSupabaseClient` (`src/lib/supabase/server.ts`), `prisma` (`src/lib/prisma.ts`).
- Produces (all from `src/app/(portal)/admin/actions.ts`, consumed by Tasks 4-7):
  ```ts
  export interface CreateBookingInput {
    customerEmail: string;
    customerName: string; // only used if a new customer account must be invited
    destination: string;
    packageName: string;
    startDate: string; // ISO date string
    endDate: string;   // ISO date string
    guests: string;
    totalPrice: number;
    managerId: string;
  }
  export async function createBooking(input: CreateBookingInput): Promise<{ error: string } | { bookingId: string }>

  export async function reassignBookingManager(bookingId: string, managerId: string): Promise<{ error: string } | { success: true }>

  export interface BookingDetail {
    id: string;
    bookingCode: string;
    customer: { id: string; name: string; email: string; phone: string | null; accountStatus: "invited" | "active" };
    manager: { id: string; name: string } | null;
    destination: string;
    packageName: string;
    startDate: string; // ISO
    endDate: string;   // ISO
    guests: string;
    totalPrice: string; // formatted, e.g. "$7,987.00"
    paymentStatus: string;
    tripStatus: string;
    itinerary: Array<{ id: string; dayNumber: number; title: string; location: string; dateTime: string; state: "done" | "active" | "upcoming" }>;
  }
  export async function getBookingDetail(bookingId: string): Promise<BookingDetail | { error: string }>
  ```

- [ ] **Step 1: Write the failing authorization tests (one set, reused across all three actions)**

```ts
// tests/app/admin/actions.test.ts
test("createBooking returns an error and does not touch the database for a staff caller", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  const result = await createBooking(validInput);
  expect(result).toEqual({ error: "Forbidden" });
  expect(prismaCreateMock).not.toHaveBeenCalled();
});

test("reassignBookingManager returns an error for a customer caller", async () => { /* same shape */ });

test("getBookingDetail returns an error for an unauthenticated caller", async () => {
  getSessionRoleMock.mockResolvedValue(null);
  const result = await getBookingDetail("some-id");
  expect(result).toEqual({ error: "Forbidden" });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:unit -- admin/actions`
Expected: FAIL — module doesn't exist yet.

- [ ] **Step 3: Implement the authorization guard and all three function signatures**

Each function starts by resolving `getSessionRole` via `createServerSupabaseClient()`; if the role isn't `"admin"`, return `{ error: "Forbidden" }` immediately (no DB access). Stub the rest of each function's body for now (return a placeholder) — the next steps fill them in.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test:unit -- admin/actions`
Expected: PASS (the three authorization tests)

- [ ] **Step 5: Write the failing tests for `createBooking`'s customer-resolution logic**

```ts
test("createBooking invites a new customer and creates the booking when the email doesn't exist yet", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaFindUniqueMock.mockResolvedValue(null); // no existing user with that email
  createUserWithRoleMock.mockResolvedValue({ id: "new-customer-id" });
  prismaBookingCreateMock.mockResolvedValue({ id: "booking-1" });

  const result = await createBooking(validInput);

  expect(createUserWithRoleMock).toHaveBeenCalledWith({
    email: validInput.customerEmail,
    name: validInput.customerName,
    role: "customer",
  }); // no `password` key — the invite path
  expect(prismaBookingCreateMock).toHaveBeenCalledWith(
    expect.objectContaining({ data: expect.objectContaining({ customerId: "new-customer-id" }) })
  );
  expect(result).toEqual({ bookingId: "booking-1" });
});

test("createBooking reuses an existing customer account without re-inviting", async () => {
  prismaFindUniqueMock.mockResolvedValue({ id: "existing-id", role: "customer" });
  await createBooking(validInput);
  expect(createUserWithRoleMock).not.toHaveBeenCalled();
});

test("createBooking errors when the email belongs to a staff or admin account", async () => {
  prismaFindUniqueMock.mockResolvedValue({ id: "staff-id", role: "staff" });
  const result = await createBooking(validInput);
  expect(result).toEqual({ error: "That email belongs to a staff or admin account, not a customer." });
  expect(prismaBookingCreateMock).not.toHaveBeenCalled();
});
```

- [ ] **Step 6: Run tests to verify they fail**

Run: `npm run test:unit -- admin/actions`
Expected: FAIL

- [ ] **Step 7: Implement `createBooking`'s body**

Looks up `prisma.user.findUnique({ where: { email: input.customerEmail } })`. If found with `role !== "customer"`, return the error above. If found with `role === "customer"`, use its `id`. If not found, call `createUserWithRole({ email: input.customerEmail, name: input.customerName, role: "customer" })` (no `password`) and use the returned `id`. Then `prisma.booking.create` with `customerId`, `managerId: input.managerId`, the rest of `input`'s fields mapped onto the schema's camelCase columns, `bookingCode` generated as a short unique string (e.g. `"TP-" + Math.floor(10000 + Math.random() * 90000)`, consistent with the prototype's `"WF-" + ...` pattern), `tripStatus: "Upcoming"`, `paymentStatus: "Pending"`. Return `{ bookingId: created.id }`.

- [ ] **Step 8: Run tests to verify they pass**

Run: `npm run test:unit -- admin/actions`
Expected: PASS

- [ ] **Step 9: Write the failing tests for `reassignBookingManager`**

```ts
test("reassignBookingManager updates managerId when the target is a real staff user", async () => {
  prismaFindUniqueMock.mockResolvedValue({ id: "staff-2", role: "staff" });
  const result = await reassignBookingManager("booking-1", "staff-2");
  expect(prismaBookingUpdateMock).toHaveBeenCalledWith({
    where: { id: "booking-1" },
    data: { managerId: "staff-2" },
  });
  expect(result).toEqual({ success: true });
});

test("reassignBookingManager errors when the target id isn't a staff user", async () => {
  prismaFindUniqueMock.mockResolvedValue(null);
  const result = await reassignBookingManager("booking-1", "not-a-real-id");
  expect(result).toEqual({ error: "That manager doesn't exist." });
  expect(prismaBookingUpdateMock).not.toHaveBeenCalled();
});

test("reassignBookingManager errors when the target id is a customer, not staff", async () => {
  prismaFindUniqueMock.mockResolvedValue({ id: "cust-1", role: "customer" });
  const result = await reassignBookingManager("booking-1", "cust-1");
  expect(result).toEqual({ error: "That manager doesn't exist." });
});
```

- [ ] **Step 10: Run tests to verify they fail, then implement, then verify they pass**

Run: `npm run test:unit -- admin/actions` (expect FAIL, implement, rerun, expect PASS)

Implementation: look up the target id via `prisma.user.findUnique`; if missing or `role !== "staff"`, return the "doesn't exist" error above. Otherwise `prisma.booking.update({ where: { id: bookingId }, data: { managerId } })`, return `{ success: true }`.

- [ ] **Step 11: Write the failing test for `getBookingDetail`**

```ts
test("getBookingDetail returns the shaped booking data for an admin caller", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaBookingFindUniqueMock.mockResolvedValue({
    id: "booking-1", bookingCode: "TP-12345",
    customer: { id: "c1", name: "Sarah Jenkins", email: "sarah@example.com", phone: null, accountStatus: "active" },
    manager: { id: "m1", name: "Elena Rostova" },
    destination: "Bali", packageName: "Bali Luxury Escape",
    startDate: new Date("2026-01-10"), endDate: new Date("2026-01-17"),
    guests: "2 Adults", totalPrice: "7987.00",
    paymentStatus: "Paid in Full", tripStatus: "In Progress",
    itineraryItems: [{ id: "i1", dayNumber: 1, title: "Arrival", location: "Bali", dateTime: new Date("2026-01-10T12:00:00Z"), state: "active" }],
  });

  const result = await getBookingDetail("booking-1");
  expect(result).toMatchObject({
    id: "booking-1",
    customer: { accountStatus: "active" },
    itinerary: [expect.objectContaining({ title: "Arrival", state: "active" })],
  });
});

test("getBookingDetail errors when the booking doesn't exist", async () => {
  prismaBookingFindUniqueMock.mockResolvedValue(null);
  const result = await getBookingDetail("missing-id");
  expect(result).toEqual({ error: "Booking not found." });
});
```

- [ ] **Step 12: Run test to verify it fails, implement, verify it passes**

Implementation: `prisma.booking.findUnique` with `include: { customer: true, manager: true, itineraryItems: { orderBy: { dayNumber: "asc" } } }`; if null, return the not-found error; otherwise map the Prisma result onto the `BookingDetail` shape (format `totalPrice` as a currency string, dates as ISO strings).

- [ ] **Step 13: Commit**

```bash
git add src/app/\(portal\)/admin/actions.ts tests/app/admin/actions.test.ts
git commit -m "feat: add admin booking server actions"
```

---

### Task 4: Shared admin UI components (KPI card, booking table, both modals)

**Files:**
- Create: `src/components/admin/kpi-card.tsx`
- Create: `src/components/admin/booking-table.tsx`
- Create: `src/components/admin/new-booking-modal.tsx`
- Create: `src/components/admin/booking-detail-modal.tsx`
- Test: `tests/components/admin/kpi-card.test.ts`
- Test: `tests/components/admin/booking-table.test.ts`

**Interfaces:**
- Consumes: `createBooking`, `reassignBookingManager`, `getBookingDetail`, `CreateBookingInput`, `BookingDetail` (Task 3).
- Produces (consumed by Tasks 5-7):
  ```ts
  export function KpiCard(props: { title: string; value: string; subtitle: string; icon: string; colorClassName: string }): JSX.Element

  export interface BookingRowData {
    id: string;
    bookingCode: string;
    customerName: string;
    destination: string;
    packageName: string;
    dates: string; // pre-formatted, e.g. "Jan 10 - Jan 17"
    managerName: string;
    tripStatus: string;
    paymentStatus: string;
    pendingAccountSetup: boolean;
  }
  export function BookingTable(props: { bookings: BookingRowData[]; onSelectBooking: (bookingId: string) => void }): JSX.Element

  export function NewBookingModal(props: { open: boolean; onClose: () => void; managers: Array<{ id: string; name: string }>; onCreated: (bookingId: string) => void }): JSX.Element

  export function BookingDetailModal(props: { bookingId: string | null; onClose: () => void; managers: Array<{ id: string; name: string }> }): JSX.Element
  ```

- [ ] **Step 1: Write the failing test for `KpiCard`**

```ts
// tests/components/admin/kpi-card.test.ts
test("renders the title, value, and subtitle text", () => {
  render(<KpiCard title="Live Ongoing Trips" value="3" subtitle="Active travelers right now" icon="plane-takeoff" colorClassName="text-sky-600 bg-sky-50" />);
  expect(screen.getByText("Live Ongoing Trips")).toBeInTheDocument();
  expect(screen.getByText("3")).toBeInTheDocument();
  expect(screen.getByText("Active travelers right now")).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:unit -- kpi-card`
Expected: FAIL

- [ ] **Step 3: Implement `KpiCard`**

A small presentational card matching the prototype's `kpiCard()` HTML helper (rounded card, icon in a colored circle using `colorClassName`, title/value/subtitle text) — follow the prototype's existing Tailwind classes for this element (`index.html`'s `function kpiCard(...)`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:unit -- kpi-card`
Expected: PASS

- [ ] **Step 5: Write the failing test for `BookingTable`**

```ts
// tests/components/admin/booking-table.test.ts
test("renders one row per booking and calls onSelectBooking with the clicked row's id", async () => {
  const onSelectBooking = vi.fn();
  render(<BookingTable bookings={[{ id: "b1", bookingCode: "TP-1", customerName: "Sarah Jenkins", destination: "Bali", packageName: "Luxury Escape", dates: "Jan 10 - Jan 17", managerName: "Elena Rostova", tripStatus: "In Progress", paymentStatus: "Paid in Full", pendingAccountSetup: false }]} onSelectBooking={onSelectBooking} />);
  await userEvent.click(screen.getByText("Sarah Jenkins"));
  expect(onSelectBooking).toHaveBeenCalledWith("b1");
});

test("shows a Pending account setup badge when pendingAccountSetup is true", () => {
  render(<BookingTable bookings={[{ /* ...as above... */ pendingAccountSetup: true }]} onSelectBooking={vi.fn()} />);
  expect(screen.getByText("Pending account setup")).toBeInTheDocument();
});
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npm run test:unit -- booking-table`
Expected: FAIL

- [ ] **Step 7: Implement `BookingTable`**

A table/list matching the prototype's `tripsTableHTML()` row layout (customer, destination/package, dates, manager, status badge). Each row's click handler calls `onSelectBooking(booking.id)`. When `pendingAccountSetup` is true, render a small "Pending account setup" badge next to the customer name.

- [ ] **Step 8: Run test to verify it passes**

Run: `npm run test:unit -- booking-table`
Expected: PASS

- [ ] **Step 9: Implement `NewBookingModal`** (no dedicated unit test — exercised end-to-end by Tasks 5-7's page-level tests, since its only logic is calling `createBooking` and displaying the result)

A `"use client"` overlay modal (matching the prototype's `#new-booking-modal` markup/fields: customer email, customer name, destination, package name, start date, end date, guests, total price, manager select populated from `managers`). On submit, calls `createBooking` with the form values; on `{ error }`, displays it inline; on `{ bookingId }`, calls `onCreated(bookingId)` and `onClose()`. The submit button's background uses `branding.primaryColor` via inline `style`, same pattern as the login page's submit button (Foundation's final-review fix) — not a hardcoded `sky-600` class.

- [ ] **Step 10: Implement `BookingDetailModal`** (no dedicated unit test — same reasoning as Step 9)

A `"use client"` overlay modal. When `bookingId` is non-null, calls `getBookingDetail(bookingId)` in a `useEffect` and renders the result (customer info, itinerary timeline matching the prototype's `#modal-timeline` markup, manager info). Shows a reassign `<select>` (populated from `managers`) that calls `reassignBookingManager(bookingId, newManagerId)` on change, then re-fetches the detail to reflect the change. Shows "Pending account setup" next to the customer's name when `customer.accountStatus === "invited"`.

- [ ] **Step 11: Commit**

```bash
git add src/components/admin tests/components/admin
git commit -m "feat: add shared admin booking UI components"
```

---

### Task 5: Overview page

**Files:**
- Modify: `src/app/(portal)/admin/overview/page.tsx` (replace placeholder)
- Create: `src/components/admin/manager-workload.tsx`
- Create: `src/components/admin/admin-page-client.tsx` (shared client wrapper owning modal-open state — see note)
- Test: `tests/app/admin/overview.test.ts`

**Interfaces:**
- Consumes: `KpiCard`, `BookingTable`, `NewBookingModal`, `BookingDetailModal`, `BookingRowData` (Task 4).
- Produces: `AdminPageClient(props: { bookings: BookingRowData[]; managers: Array<{id: string; name: string}>; newBookingButtonLabel?: string; children?: React.ReactNode })` — a thin client wrapper that owns `selectedBookingId`/`newBookingOpen` state and renders `BookingTable` + both modals together. Tasks 6 and 7 reuse this same component so the modal-wiring code isn't duplicated per page.

**Note for the implementer:** since the booking-detail/new-booking modals need client-side state (open/closed, selected id) but the page itself needs server-side Prisma data, this task introduces the one shared client wrapper described above. Build it generically enough here that Tasks 6-7 can reuse it without modification — it shouldn't contain anything Overview-specific.

- [ ] **Step 1: Write the failing test for the Overview page**

```ts
// tests/app/admin/overview.test.ts
test("renders KPI values computed from real booking/checkpoint data", async () => {
  // mock prisma.booking.findMany / count and prisma.checkpoint.count (or
  // however the page queries) to return a known fixture set; render the
  // page (it's an async Server Component — call it directly and render
  // the resolved JSX, matching however other Server Component tests in
  // this repo are structured, e.g. tests/app/portal-layout.test.ts);
  // assert the KPI numbers shown match what the fixture implies.
});

test("renders $0 and empty states with zero bookings", async () => {
  // mock everything to return empty arrays/zero counts; assert no
  // "NaN"/"Infinity" text appears and a $0 total is shown
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:unit -- overview.test`
Expected: FAIL

- [ ] **Step 3: Implement the Overview page's data queries and layout**

`src/app/(portal)/admin/overview/page.tsx` (async Server Component): queries `prisma.booking.findMany` (with `customer`/`manager` includes, ordered by `createdAt` desc, take the most recent few for the snapshot table), `prisma.booking.count` filtered to `tripStatus` in `["In Progress", "Boarding Soon"]` for the "Live Ongoing Trips" KPI, a sum of `totalPrice` for bookings whose `paymentStatus` is `"Paid in Full"` or `"Partially Paid"` for "Total Bookings Value", `prisma.user.findMany({ where: { role: "staff" } })` with a count of their assigned bookings for the manager-workload widget and the "Active Trip Managers" KPI, and `prisma.checkpoint.count` filtered to `isCompleted: false` and `scheduledTime <= (now + 24h)` for "Urgent Checkpoints" (per Global Constraints — this also catches overdue ones, not just upcoming). Renders four `KpiCard`s, then `AdminPageClient` with the mapped `BookingRowData[]`, `managers` mapped from the same staff query to `{id, name}[]`, and the `ManagerWorkload` widget as a child.

- [ ] **Step 4: Implement `ManagerWorkload`**

`src/components/admin/manager-workload.tsx` — presentational, matching the prototype's workload-bar widget (`renderAdminOverview`'s "Manager Workload" section): one row per staff member with their name, region (or "Unassigned" if null), a `count/capacity` label, and a progress bar.

- [ ] **Step 5: Implement `AdminPageClient`**

`src/components/admin/admin-page-client.tsx` — `"use client"`. Owns `selectedBookingId: string | null` and `newBookingOpen: boolean` state. Renders a "New Booking" button (opens `NewBookingModal`; background color uses `branding.primaryColor` via inline `style`, same as `NewBookingModal`'s own submit button), the `BookingTable` (its `onSelectBooking` sets `selectedBookingId`), `BookingDetailModal` (bound to `selectedBookingId`), and `{children}` (for page-specific extra content like `ManagerWorkload`). On `NewBookingModal`'s `onCreated`, calls `router.refresh()` (Next.js) so the Server Component re-fetches and the new booking appears without a full reload. Accepts an optional `newBookingButtonLabel` prop (default `"New Booking"`) so Task 6/7 can show `"Add Trip Booking"` / `"New Customer Booking"` instead, matching the prototype's per-page button copy without duplicating this component.

- [ ] **Step 6: Run test to verify it passes**

Run: `npm run test:unit -- overview.test`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/app/\(portal\)/admin/overview src/components/admin/manager-workload.tsx src/components/admin/admin-page-client.tsx tests/app/admin/overview.test.ts
git commit -m "feat: implement admin overview page with real data"
```

---

### Task 6: All Ongoing Trips page

**Files:**
- Modify: `src/app/(portal)/admin/trips/page.tsx` (replace placeholder)
- Test: `tests/app/admin/trips.test.ts`

**Interfaces:**
- Consumes: `AdminPageClient` (Task 5), `BookingRowData` (Task 4).

- [ ] **Step 1: Write the failing test for the filter behavior**

```ts
// tests/app/admin/trips.test.ts
test("shows all bookings when no status filter is applied, and only matching ones when one is", async () => {
  // fixture: two bookings, tripStatus "In Progress" and "Upcoming"
  // render with no filter query param -> both rows visible
  // render with ?status=Upcoming -> only the "Upcoming" one visible
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:unit -- trips.test`
Expected: FAIL

- [ ] **Step 3: Implement the page**

`src/app/(portal)/admin/trips/page.tsx` (async Server Component, reading `searchParams.status`): queries `prisma.booking.findMany` with an optional `where: { tripStatus: status }` when a valid status filter (`"Upcoming" | "Boarding Soon" | "In Progress"`) is present in `searchParams`, otherwise all bookings, plus `prisma.user.findMany({ where: { role: "staff" } })` mapped to `{id, name}[]` for the `managers` prop (`NewBookingModal`'s and `BookingDetailModal`'s manager dropdowns need this list regardless of which page opens them). Renders filter chips as plain `<Link href="/admin/trips?status=...">` (server-rendered, no client state needed for the filter itself — only the modals need `AdminPageClient`), and `AdminPageClient` with the filtered `BookingRowData[]`, `managers`, and `newBookingButtonLabel="Add Trip Booking"`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:unit -- trips.test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/\(portal\)/admin/trips tests/app/admin/trips.test.ts
git commit -m "feat: implement admin all-ongoing-trips page"
```

---

### Task 7: Customers & Bookings page

**Files:**
- Modify: `src/app/(portal)/admin/customers/page.tsx` (replace placeholder)
- Create: `src/components/admin/customer-booking-card.tsx`
- Test: `tests/components/admin/customer-booking-card.test.ts`

**Interfaces:**
- Consumes: `AdminPageClient` (Task 5), `BookingRowData` (Task 4).
- Produces: `CustomerBookingCard(props: { booking: BookingRowData; onOpen: () => void }): JSX.Element`

- [ ] **Step 1: Write the failing test for `CustomerBookingCard`**

```ts
// tests/components/admin/customer-booking-card.test.ts
test("renders customer name, booking code, destination, and manager name; calls onOpen when clicked", async () => {
  const onOpen = vi.fn();
  render(<CustomerBookingCard booking={{ id: "b1", bookingCode: "TP-1", customerName: "Sarah Jenkins", destination: "Bali", packageName: "Luxury Escape", dates: "Jan 10 - Jan 17", managerName: "Elena Rostova", tripStatus: "In Progress", paymentStatus: "Paid in Full", pendingAccountSetup: false }} onOpen={onOpen} />);
  expect(screen.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(screen.getByText("TP-1")).toBeInTheDocument();
  await userEvent.click(screen.getByText("Open Profile"));
  expect(onOpen).toHaveBeenCalled();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:unit -- customer-booking-card`
Expected: FAIL

- [ ] **Step 3: Implement `CustomerBookingCard`**

Matches the prototype's `renderAdminCustomers` card layout (avatar initial, customer name, booking code, status badge, destination/dates, manager info, "Open Profile →" link that calls `onOpen`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:unit -- customer-booking-card`
Expected: PASS

- [ ] **Step 5: Implement the page**

`src/app/(portal)/admin/customers/page.tsx` (async Server Component): queries all bookings the same way Task 6's does (no filter), plus `prisma.user.findMany({ where: { role: "staff" } })` mapped to `{id, name}[]` for the `managers` prop (same reasoning as Task 6). Renders a grid of `CustomerBookingCard`s wrapped by `AdminPageClient` with `managers` and `newBookingButtonLabel="New Customer Booking"` (so clicking "Open Profile" sets `selectedBookingId` and the shared `BookingDetailModal` opens, and the already-wired `NewBookingModal` shows the page-appropriate button copy).

- [ ] **Step 6: Commit**

```bash
git add src/app/\(portal\)/admin/customers src/components/admin/customer-booking-card.tsx tests/components/admin/customer-booking-card.test.ts
git commit -m "feat: implement admin customers-and-bookings page"
```

---

### Task 8: Trip Managers (Staff) page

**Files:**
- Modify: `src/app/(portal)/admin/staff/page.tsx` (replace placeholder)
- Create: `src/components/admin/staff-card.tsx`
- Create: `src/components/admin/invite-staff-form.tsx`
- Test: `tests/components/admin/staff-card.test.ts`
- Test: `tests/components/admin/invite-staff-form.test.ts`

**Interfaces:**
- Produces: `StaffCard(props: { staff: { id: string; name: string; region: string | null; status: string | null; rating: number | null; capacity: number | null }; assignedBookings: Array<{ id: string; customerName: string; destination: string }> }): JSX.Element`
- Produces: `InviteStaffForm(): JSX.Element` — a `"use client"` form that POSTs to the existing `/api/users/invite` route.

- [ ] **Step 1: Write the failing test for `StaffCard`**

```ts
// tests/components/admin/staff-card.test.ts
test("renders staff name, region, status, rating, capacity usage, and assigned trips", () => {
  render(<StaffCard staff={{ id: "s1", name: "Elena Rostova", region: "Europe", status: "Online", rating: 4.9, capacity: 5 }} assignedBookings={[{ id: "b1", customerName: "Sarah Jenkins", destination: "Bali" }]} />);
  expect(screen.getByText("Elena Rostova")).toBeInTheDocument();
  expect(screen.getByText("1/5 trips")).toBeInTheDocument(); // or whatever exact label format is chosen — assert it reflects assignedBookings.length / capacity
});

test("renders 'Unassigned' for a null region and 'Not yet rated' for a null rating", () => {
  render(<StaffCard staff={{ id: "s2", name: "New Hire", region: null, status: "Online", rating: null, capacity: 5 }} assignedBookings={[]} />);
  expect(screen.getByText("Unassigned")).toBeInTheDocument();
  expect(screen.getByText("Not yet rated")).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:unit -- staff-card`
Expected: FAIL

- [ ] **Step 3: Implement `StaffCard`**

Matches the prototype's `renderAdminStaff` card layout (avatar initial, name, status badge, region/rating, capacity bar, list of currently-managed trips or "Available for new trip assignments" when `assignedBookings` is empty).

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:unit -- staff-card`
Expected: PASS

- [ ] **Step 5: Write the failing test for `InviteStaffForm`**

```ts
// tests/components/admin/invite-staff-form.test.ts
test("submits name/email with role=staff to /api/users/invite and shows a success message", async () => {
  global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({ id: "new-id" }) });
  render(<InviteStaffForm />);
  await userEvent.type(screen.getByLabelText("Name"), "Jamie Lee");
  await userEvent.type(screen.getByLabelText("Email"), "jamie@example.com");
  await userEvent.click(screen.getByText("Invite"));
  expect(global.fetch).toHaveBeenCalledWith("/api/users/invite", expect.objectContaining({
    method: "POST",
    body: JSON.stringify({ email: "jamie@example.com", name: "Jamie Lee", role: "staff" }),
  }));
  expect(await screen.findByText(/invited/i)).toBeInTheDocument();
});

test("shows the server's error message when the invite fails", async () => {
  global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: "Forbidden" }) });
  render(<InviteStaffForm />);
  await userEvent.type(screen.getByLabelText("Name"), "Jamie Lee");
  await userEvent.type(screen.getByLabelText("Email"), "jamie@example.com");
  await userEvent.click(screen.getByText("Invite"));
  expect(await screen.findByText("Forbidden")).toBeInTheDocument();
});
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npm run test:unit -- invite-staff-form`
Expected: FAIL

- [ ] **Step 7: Implement `InviteStaffForm`**

A small `"use client"` form (name, email inputs, submit button) that on submit calls `fetch("/api/users/invite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, name, role: "staff" }) })`, same-origin so cookies (the admin's session) are sent automatically. Shows a success message on `res.ok`, or the response body's `error` string otherwise. The submit button's background uses `branding.primaryColor` via inline `style`, same pattern as the login page's submit button.

- [ ] **Step 8: Run test to verify it passes**

Run: `npm run test:unit -- invite-staff-form`
Expected: PASS

- [ ] **Step 9: Implement the page**

`src/app/(portal)/admin/staff/page.tsx` (async Server Component): queries `prisma.user.findMany({ where: { role: "staff" } })` plus each one's assigned bookings (`prisma.booking.findMany({ where: { managerId: staff.id } })`, or a single query with an `include`), renders one `StaffCard` per staff member plus the `InviteStaffForm`. No `AdminPageClient` needed here — this page has no booking-detail/new-booking modal.

- [ ] **Step 10: Commit**

```bash
git add src/app/\(portal\)/admin/staff src/components/admin/staff-card.tsx src/components/admin/invite-staff-form.tsx tests/components/admin
git commit -m "feat: implement admin trip-managers page with staff invite"
```

---

### Task 9: Revenue & Reports page

**Files:**
- Modify: `src/app/(portal)/admin/reports/page.tsx` (replace placeholder)
- Create: `src/components/admin/revenue-chart.tsx`
- Create: `src/components/admin/top-destinations.tsx`
- Test: `tests/components/admin/revenue-chart.test.ts`
- Test: `tests/app/admin/reports.test.ts`

**Interfaces:**
- Consumes: `KpiCard` (Task 4).
- Produces: `RevenueChart(props: { months: Array<{ label: string; amount: number }> }): JSX.Element`, `TopDestinations(props: { destinations: Array<{ name: string; totalValue: number; bookingCount: number }> }): JSX.Element`.

- [ ] **Step 1: Write the failing test for `RevenueChart`**

```ts
// tests/components/admin/revenue-chart.test.ts
test("renders one bar per month with its label and formatted amount", () => {
  render(<RevenueChart months={[{ label: "Jan", amount: 62000 }, { label: "Feb", amount: 78000 }]} />);
  expect(screen.getByText("Jan")).toBeInTheDocument();
  expect(screen.getByText("$62,000")).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails, implement `RevenueChart`, verify it passes**

Implementation: a simple CSS-bar chart (height proportional to `amount / max(amounts)`), matching the prototype's bar-chart visual style — no new charting library dependency needed for this.

- [ ] **Step 3: Implement `TopDestinations`** (no dedicated test — purely presentational, exercised by the page test in Step 6)

A ranked list of destinations by `totalValue`, matching the prototype's "Top Performing Destinations" panel.

- [ ] **Step 4: Write the failing test for the Reports page's revenue-inclusion rule**

```ts
// tests/app/admin/reports.test.ts
test("YTD revenue and average booking value only count Paid in Full and Partially Paid bookings", async () => {
  // fixture: three bookings, totalPrice 1000/2000/3000, paymentStatus
  // "Paid in Full"/"Partially Paid"/"Pending" respectively; assert the
  // rendered YTD revenue is 3000 (1000+2000, excluding the 3000 Pending
  // one) and average booking value is 1500 (3000 / 2 counted bookings)
});

test("renders $0 with zero bookings, not NaN", async () => {
  // mock empty booking fetch; assert no "NaN"/"Infinity" text appears
});
```

- [ ] **Step 5: Run test to verify it fails**

Run: `npm run test:unit -- reports.test`
Expected: FAIL

- [ ] **Step 6: Implement the page**

`src/app/(portal)/admin/reports/page.tsx` (async Server Component): queries `prisma.booking.findMany` filtered to `paymentStatus` in `["Paid in Full", "Partially Paid"]` for YTD Revenue (sum of `totalPrice`) and Average Booking Value (that sum divided by the filtered count, guarding against division by zero — render `$0` when the count is 0), groups by `destination` for `TopDestinations`, buckets by month for `RevenueChart`'s `months` prop, and computes "Repeat Traveler Rate" as the percentage of distinct customers with more than one booking. Renders four `KpiCard`s (reusing Task 4's component — YTD Revenue, Average Booking Value, Repeat Traveler Rate), `RevenueChart`, and `TopDestinations`.

- [ ] **Step 7: Run test to verify it passes**

Run: `npm run test:unit -- reports.test`
Expected: PASS

- [ ] **Step 8: Commit**

```bash
git add src/app/\(portal\)/admin/reports src/components/admin/revenue-chart.tsx src/components/admin/top-destinations.tsx tests/
git commit -m "feat: implement admin revenue-and-reports page"
```

---

### Task 10: Demo seed data extension

**Files:**
- Modify: `prisma/seed.ts`

**Interfaces:**
- Consumes: `createUserWithRole`, `prisma` (existing).

- [ ] **Step 1: Extend the seed script**

In `prisma/seed.ts`'s `main()`, after the existing three demo accounts are seeded (still behind the same `SEED_DEMO_ACCOUNTS === "true"` guard — don't add a second flag), add:

- Two additional staff accounts (demo-only, created via the **password path** like the three baseline accounts — not the invite path, so seeding never sends a live email or depends on network-dependent invite validation): e.g. `marco@travelpro.demo` (region `"Asia Pacific"`) and `priya@travelpro.demo` (region `"Americas"`), each with a random/throwaway password (never documented or published, unlike `DEMO_PASSWORD` — these exist only so the Trip Managers page has more than one card to show, not so anyone logs in as them). Set their `capacity`/`status`/`rating` directly via `prisma.user.update` after creation, matching Global Constraints' defaults plus a plausible `rating` (e.g. 4.7-4.9) so the demo looks populated. All three (the original seeded staff + these two) get `accountStatus: "active"`.
- Three to four sample bookings linked to the seeded `customer@travelpro.demo` account and split across the staff accounts as managers, using the exact `tripStatus`/`paymentStatus` values from Global Constraints (include at least one of each `tripStatus` value and at least one `"Pending"` `paymentStatus` booking, so the status filters and the revenue-exclusion rule both have something real to show).
- Two to three `ItineraryItem` rows on one of the bookings (mixing `"done"`, `"active"`, `"upcoming"` states), matching the prototype's timeline example.
- One or two `Checkpoint` rows, `staffId` set to one of the seeded staff accounts, `isCompleted: false`, `scheduledTime` set close enough to "now" (e.g. 40 minutes out, matching the prototype's own "Zurich pickup in 40m" example) to satisfy the "urgent" rule from Global Constraints — so the Overview page's "Urgent Checkpoints" KPI shows real content in the demo instead of zero. Since this value is fixed at the moment the seed first runs, it will age past the 24-hour window eventually; that's expected and harmless for a demo re-seeded periodically, not a bug to fix here.

Idempotency for these new rows: give each sample booking a **fixed, hardcoded `bookingCode`** (e.g. `"TP-DEMO-1"`, `"TP-DEMO-2"`, ...) and check for its existence via `prisma.booking.findUnique({ where: { bookingCode } })` before creating — the same existence-check-then-skip pattern the three baseline accounts already use, keyed on `bookingCode` instead of `email` since bookings have no email. A sample booking's `ItineraryItem`/`Checkpoint` child rows have no natural unique key of their own — skip creating a booking's children entirely whenever that booking already existed (don't run a separate existence check per child row); only create the children in the same branch where the parent booking itself was just newly created.

- [ ] **Step 2: Run the seed script against the real database and verify**

Run: `SEED_DEMO_ACCOUNTS=true npx prisma db seed`
Expected: completes without error; a second run (`SEED_DEMO_ACCOUNTS=true npx prisma db seed` again) completes without error and without duplicating rows (check via `prisma.booking.count()`/`prisma.user.count()` before and after the second run — counts unchanged).

- [ ] **Step 3: Commit**

```bash
git add prisma/seed.ts
git commit -m "feat: extend demo seed data with sample bookings and staff"
```
