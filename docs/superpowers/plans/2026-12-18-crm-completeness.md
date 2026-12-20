# CRM Completeness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the 11 remaining gaps between TravelPro's booking-ops portal and a "proper" travel CRM: a dummy payment gateway, real document storage, real-time messaging, SMTP email notifications, an audit log, deeper reporting, a staff-page search fix, finer staff permission tiers, calendar views, self-service password reset, and soft-delete/undo.

**Architecture:** Every task is additive to the existing Next.js App Router + Prisma/Postgres + Supabase Auth stack. Reads stay Server Components; writes stay Server Actions with a caller-identity check as their first line, following `isAdminCaller()`/`getSessionUserId()`'s existing precedent. Two features need new app-level plumbing beyond that: real-time messaging (Supabase Realtime + RLS) and scheduled email reminders (a secret-gated Route Handler meant to be hit by an external scheduler).

**Tech Stack:** Next.js 14 App Router, Prisma/Postgres, Supabase Auth + Storage + Realtime, `nodemailer` (new dependency), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-18-crm-completeness-design.md`

## Global Constraints

- Every new/changed Server Action starts with a caller-identity check and returns `{ error: "Forbidden" }` (or the existing action's established error shape) for a disallowed caller, before touching the database — matching `isAdminCaller()` in `src/app/(portal)/admin/actions.ts` and `getSessionUserId()` in `src/lib/auth/session.ts`.
- `Booking.paymentStatus`'s only three literal values anywhere in this codebase are exactly `"Pending"`, `"Partially Paid"`, `"Paid in Full"` (see `PAID_PAYMENT_STATUSES` in `src/lib/admin/booking-status.ts` and `createBooking`'s initial `"Pending"`). `recordPayment`'s recomputed status must use these three and no others.
- Mock payment gateway: `chargeMock({ amount }: { amount: number }): Promise<{ success: true; gatewayTxnId: string }>` in `src/lib/payments/mock-gateway.ts`, always succeeds, `gatewayTxnId` is `mock_<uuid>`. This is the one function a real gateway integration replaces later — nothing else in the payments feature should assume "always succeeds."
- Supabase Storage bucket for documents: `documents`, private. Object path: `bookings/<bookingId>/<uuid>-<originalFilename>`. `Document.fileUrl` stores this path, not a public URL.
- New env vars, added to `.env`/`.env.example`, never echoed back in any response: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `CRON_SECRET`.
- Cron reminder route (`src/app/api/cron/checkpoint-reminders/route.ts`) requires header `Authorization: Bearer <CRON_SECRET>`, compared with `crypto.timingSafeEqual` on equal-length buffers (check `.length` first and return 401 on mismatch before calling `timingSafeEqual`, since it throws on unequal lengths).
- `AuditLog` model fields, exactly: `{ id, actorId, actorName, action, entityType, entityId, summary, createdAt }`, with `@@index([createdAt])` and `@@index([entityType])`.
- `User.staffRank` is a new enum field (`StaffRank { junior senior }`, `@default(junior)`) — meaningful only when `role = staff`, ignored otherwise.
- `deletedAt DateTime?` is added to `Booking` and `User`. A Prisma Client Extension on the default `prisma` export (`src/lib/prisma.ts`) auto-injects `deletedAt: null` into every `findMany`/`findFirst`/`count`/`findUnique`/`findUniqueOrThrow` call on those two models (the latter two rerouted to `findFirst`/`findFirstOrThrow` under the hood, since Prisma can't filter `findUnique` on a non-unique field). `prismaWithDeleted` is the plain, unextended client, exported alongside `prisma`, used only by the Trash page and restore actions.
- Soft-deleting a `User` also bans their Supabase Auth account: `auth.admin.updateUserById(id, { ban_duration: "87600h" })`. Restoring clears `deletedAt` and un-bans (`ban_duration: "none"`).
- Messaging: one thread per `bookingId`, between `booking.customerId` and `booking.managerId`. Realtime RLS policy on `public.messages` must reference the real (unmapped, camelCase) column names: `auth.uid() = "senderId" OR auth.uid() = "receiverId"`.
- `reassignBookingManager` (already defined in `src/app/(portal)/admin/actions.ts`) is extended in place, never duplicated — there is exactly one function of that name for the whole app.
- `src/lib/admin/booking-search.ts`'s `customerSearchFilter` is renamed to `accountSearchFilter` (it was never customer-specific — it's a name/email `contains` filter usable for any `User` row) and both the Customers page and the new Staff-page search use it.

## Review Focus

- `updateBooking` must only fire the "you've been assigned" email when `managerId` actually changed — most calls edit price/status/dates and must never send it. (Task 16)
- A customer must never be able to invoke `recordPayment`, `uploadDocument`, or `reassignBookingManager` — these stay admin-only (`reassignBookingManager`: admin or senior staff), and the test suite must assert a customer-role caller gets `{ error: "Forbidden" }`, not just that an admin succeeds. (Tasks 9, 10, 13)
- A soft-deleted `Booking`/`User` must disappear from a `findUnique` lookup, not just a list query — the Client Extension's `findUnique` reroute is the one part of this plan with no prior precedent in this codebase, and it is exactly the kind of thing that looks right until a booking-detail page still shows a "deleted" trip. (Task 4)
- The cron reminder route must be idempotent under multiple fires: once `reminderSentAt` is set for a checkpoint, a second invocation within the same 24h window must not re-send that reminder. (Task 17)
- Two different roles read the same `/customer/manager` ↔ `/staff/inbox` thread; `sendMessage`/`markThreadRead` must scope strictly to "caller is this booking's customer or its manager" — a staff member who doesn't manage a given booking must not be able to read or post into its thread, and this must be tested with a non-owning staff caller, not just an unauthenticated one. (Task 24)

---

### Task 1: Audit log — model and `recordAudit` helper

**Files:**
- Modify: `prisma/schema.prisma` (add `AuditLog` model)
- Create: `src/lib/audit/log.ts`
- Test: `tests/lib/audit/log.test.ts`

**Interfaces:**
- Produces: `recordAudit(input: { actorId: string; actorName: string; action: string; entityType: string; entityId: string; summary: string }): Promise<void>`, used by Task 2 onward and by every payments/documents/messaging task that follows.

- [ ] **Step 1: Add the `AuditLog` model to `prisma/schema.prisma`**

```prisma
model AuditLog {
  id         String   @id @default(uuid()) @db.Uuid
  actorId    String   @db.Uuid
  actorName  String
  action     String
  entityType String
  entityId   String
  summary    String
  createdAt  DateTime @default(now())

  @@index([createdAt])
  @@index([entityType])
  @@map("audit_logs")
}
```

Run `npx prisma migrate dev --name add_audit_log` (or `npx prisma db push` if this project uses push-based sync — check for an existing `prisma/migrations` folder first and follow whichever this repo already uses).

- [ ] **Step 2: Write the failing test**

```ts
import { afterEach, expect, test, vi } from "vitest";

const auditLogCreateMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { auditLog: { create: auditLogCreateMock } },
}));

const { recordAudit } = await import("@/lib/audit/log");

afterEach(() => vi.clearAllMocks());

test("recordAudit inserts exactly the given fields", async () => {
  await recordAudit({
    actorId: "admin-1",
    actorName: "David Chen",
    action: "booking.update",
    entityType: "booking",
    entityId: "b1",
    summary: "Changed trip status from Upcoming to Boarding Soon",
  });

  expect(auditLogCreateMock).toHaveBeenCalledWith({
    data: {
      actorId: "admin-1",
      actorName: "David Chen",
      action: "booking.update",
      entityType: "booking",
      entityId: "b1",
      summary: "Changed trip status from Upcoming to Boarding Soon",
    },
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/lib/audit/log.test.ts`
Expected: FAIL with "Cannot find module '@/lib/audit/log'"

- [ ] **Step 4: Implement `recordAudit` in `src/lib/audit/log.ts`**

A plain `prisma.auditLog.create({ data: input })`, no transformation.

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/lib/audit/log.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add prisma/schema.prisma src/lib/audit/log.ts tests/lib/audit/log.test.ts
git commit -m "feat: add audit log model and recordAudit helper"
```

---

### Task 2: Wire `recordAudit` into every existing admin/staff mutation

**Files:**
- Modify: `src/app/(portal)/admin/actions.ts` (`createBooking`, `updateBooking`, `deleteBooking`, `reassignBookingManager`)
- Modify: `src/app/(portal)/admin/user-actions.ts` (`updateUser`, `deleteUser`)
- Modify: `src/app/(portal)/staff/actions.ts` (`markCheckpointComplete`)
- Test: extend `tests/app/admin/actions.test.ts`, `tests/app/admin/user-actions.test.ts`, `tests/app/staff/actions.test.ts`

**Interfaces:**
- Consumes: `recordAudit` from Task 1.
- Produces: nothing new — every existing action's return shape and behavior on failure is unchanged. This task only adds one `recordAudit(...)` call on the success path of each, after the mutating `prisma` call succeeds and before `return`.

- [ ] **Step 1: Write the failing tests**

Add one assertion per action in its existing test file (the action's existing success-path test, extended — not a new test), each mocking `prisma.auditLog.create` alongside that file's existing `prisma` mock and asserting it was called with the right `action`/`entityType`/`entityId`. Example for `createBooking`:

```ts
test("createBooking records an audit log entry on success", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  // ...existing arrangement that makes createBooking succeed...
  await createBooking(validInput);
  expect(auditLogCreateMock).toHaveBeenCalledWith(
    expect.objectContaining({ data: expect.objectContaining({ action: "booking.create", entityType: "booking" }) })
  );
});
```

Use this `action` string per call site: `"booking.create"`, `"booking.update"`, `"booking.delete"`, `"booking.reassign_manager"`, `"user.update"`, `"user.delete"`, `"checkpoint.complete"`. `entityType` is `"booking"`, `"user"`, or `"checkpoint"` to match. `entityId` is the relevant row's id. `actorId`/`actorName` come from the caller's session user id and their Prisma `name` (an extra `prisma.user.findUnique` lookup on the caller's own id, or — simpler — extend each file's existing caller-check helper to also return the caller's id/name instead of just a boolean, so this doesn't require a second query; the implementer's call which shape fits each file better, since `isAdminCaller()` currently returns only `boolean`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/admin/actions.test.ts tests/app/admin/user-actions.test.ts tests/app/staff/actions.test.ts`
Expected: FAIL (no `recordAudit` call yet)

- [ ] **Step 3: Add the `recordAudit` call to each action**

Import `recordAudit` from `@/lib/audit/log` in all three files; call it once, right before each action's success `return`, with a short human-readable `summary` (e.g. `` `Changed trip status from ${before} to ${after}` `` for `updateBooking`, `` `Reassigned ${destination} to ${newManagerName}` `` for `reassignBookingManager`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/admin/actions.test.ts tests/app/admin/user-actions.test.ts tests/app/staff/actions.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/admin/actions.ts" "src/app/(portal)/admin/user-actions.ts" "src/app/(portal)/staff/actions.ts" tests/app/admin/actions.test.ts tests/app/admin/user-actions.test.ts tests/app/staff/actions.test.ts
git commit -m "feat: record an audit log entry on every admin/staff mutation"
```

---

### Task 3: `/admin/activity` page

**Files:**
- Create: `src/app/(portal)/admin/activity/page.tsx`
- Modify: `src/config/nav.ts` (add an `activity` entry to `admin.pages`)
- Test: `tests/app/admin/activity.test.ts`

**Interfaces:**
- Consumes: the `AuditLog` model from Task 1/2.
- Produces: nothing new for later tasks.

- [ ] **Step 1: Write the failing test**

```ts
// @vitest-environment jsdom
test("renders one row per audit log entry, newest first (as queried)", async () => {
  auditLogFindManyMock.mockResolvedValue([
    { id: "a1", actorName: "David Chen", action: "booking.update", entityType: "booking", summary: "Changed trip status", createdAt: new Date("2026-12-18T10:00:00Z") },
  ]);
  render(await Page({ searchParams: {} }));
  expect(screen.getByText("Changed trip status")).toBeInTheDocument();
  expect(screen.getByText("David Chen")).toBeInTheDocument();
});

test("filters by entityType when ?entityType= is present", async () => {
  auditLogFindManyMock.mockResolvedValue([]);
  await Page({ searchParams: { entityType: "booking" } });
  expect(auditLogFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: { entityType: "booking" } })
  );
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/app/admin/activity.test.ts`
Expected: FAIL with "Cannot find module"

- [ ] **Step 3: Implement the page**

An async Server Component reading `searchParams.entityType` (validate against a small fixed set: `"booking" | "user" | "checkpoint"`, ignore anything else), querying `prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 })`, rendering a simple table (timestamp, actor, action, summary) plus a row of filter chip links (matching `trips/page.tsx`'s `TRIP_STATUS_FILTERS` chip pattern). Add `{ id: "activity", label: "Activity Log", href: "/admin/activity", icon: "history" }` to `navConfig.admin.pages` in `src/config/nav.ts` (add `"history"` to the `IconName` union/map in `src/components/shared/icon.tsx` if it isn't already there).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/app/admin/activity.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/admin/activity" src/config/nav.ts src/components/shared/icon.tsx tests/app/admin/activity.test.ts
git commit -m "feat: add admin activity log page"
```

---

### Task 4: Soft-delete schema and Prisma Client Extension

**Files:**
- Modify: `prisma/schema.prisma` (add `deletedAt DateTime?` to `Booking` and `User`)
- Modify: `src/lib/prisma.ts`
- Test: `tests/lib/prisma-soft-delete.test.ts`

**Interfaces:**
- Produces: the default `prisma` export silently excludes soft-deleted `Booking`/`User` rows from `findMany`/`findFirst`/`count`/`findUnique`/`findUniqueOrThrow`. A second export, `prismaWithDeleted`, is the plain client with no such filtering. Task 5 (wiring delete/restore) and the Trash page (Task 6) are the only consumers of `prismaWithDeleted`; every other task in this plan keeps importing `prisma` exactly as today.

- [ ] **Step 1: Add `deletedAt` to the schema and migrate**

```prisma
model Booking {
  // ...existing fields...
  deletedAt DateTime? @map("deleted_at")
}

model User {
  // ...existing fields...
  deletedAt DateTime? @map("deleted_at")
}
```

Run `npx prisma migrate dev --name add_soft_delete` (matching whichever migration tool Task 1 used).

- [ ] **Step 2: Write the failing test**

```ts
import { afterEach, expect, test, vi } from "vitest";

const findManyMock = vi.fn();
const findFirstMock = vi.fn();
const findUniqueMock = vi.fn();
vi.mock("@prisma/client", async () => {
  const actual = await vi.importActual<typeof import("@prisma/client")>("@prisma/client");
  return {
    ...actual,
    PrismaClient: vi.fn().mockImplementation(() => ({
      $extends: vi.fn(function (this: unknown) { return this; }),
      booking: { findMany: findManyMock, findFirst: findFirstMock, findUnique: findUniqueMock },
    })),
  };
});
```

Given how much `$extends`'s real query-override mechanics differ from a simple mock, prefer an **integration-style** test instead (matching this repo's existing `tests/integration/cascade-delete.test.ts` precedent, which already hits a real database): create a `User` row, set its `deletedAt` to now via `prismaWithDeleted.user.update`, then assert `prisma.user.findUnique({ where: { id } })` returns `null` and `prisma.user.findMany({ where: { role: "customer" } })` excludes it, while `prismaWithDeleted.user.findUnique({ where: { id } })` still returns the row. Clean up the created row via `prismaWithDeleted.user.delete` in the test.

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/lib/prisma-soft-delete.test.ts`
Expected: FAIL (soft-deleted row still returned by `prisma.user.findUnique`)

- [ ] **Step 4: Implement the extension in `src/lib/prisma.ts`**

Rename the current `new PrismaClient()` construction to a `base` client. Build `const prisma = base.$extends({ query: { booking: { ... }, user: { ... } } })` using Prisma's [client extensions `query` component](https://www.prisma.io/docs/orm/prisma-client/client-extensions/query) to: (a) merge `deletedAt: null` into `args.where` for `findMany`/`findFirst`/`count`; (b) reroute `findUnique`/`findUniqueOrThrow` to call `args.model`'s `findFirst`/`findFirstOrThrow` operation instead, with the same `where` plus `deletedAt: null` merged in (Prisma's documented workaround, since `findUnique` can only filter on `@unique`/`@id` fields). Export `prisma` (the extended client) and `prismaWithDeleted` (`base`, unmodified) from this file. Update the dev-mode global-cache object's type to match the extended client's inferred type (`ReturnType<typeof base.$extends>` or similar — let TypeScript infer it rather than hand-writing it), and make sure the global cache stores `base`, not the extended client, so `prismaWithDeleted` is correctly re-derived from the cached `base` on every hot-reload in development.

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/lib/prisma-soft-delete.test.ts`
Expected: PASS

- [ ] **Step 6: Run the full suite to confirm nothing else broke**

Run: `npx vitest run`
Expected: PASS — every existing `prisma.*.findUnique` call site keeps working unchanged (new rows have `deletedAt: null` by default, so they're unaffected until something is actually soft-deleted).

- [ ] **Step 7: Commit**

```bash
git add prisma/schema.prisma src/lib/prisma.ts tests/lib/prisma-soft-delete.test.ts
git commit -m "feat: add soft-delete columns and a Prisma extension that hides them"
```

---

### Task 5: Wire soft-delete into `deleteBooking`/`deleteUser`, with restore actions

**Files:**
- Modify: `src/app/(portal)/admin/actions.ts` (`deleteBooking`)
- Modify: `src/app/(portal)/admin/user-actions.ts` (`deleteUser`, plus new `restoreBooking`/`restoreUser`)
- Test: extend `tests/app/admin/actions.test.ts` and `tests/app/admin/user-actions.test.ts`

**Interfaces:**
- Consumes: `prismaWithDeleted` from Task 4, `recordAudit` from Task 1.
- Produces: `restoreBooking(bookingId: string): Promise<{ error: string } | { success: true }>` and `restoreUser(userId: string): Promise<{ error: string } | { success: true }>` in `user-actions.ts`, used by Task 6's Trash page.

- [ ] **Step 1: Write the failing tests**

```ts
test("deleteBooking sets deletedAt instead of hard-deleting", async () => {
  // ...existing live-trip-check arrangement...
  await deleteBooking("b1");
  expect(txBookingUpdateMock).toHaveBeenCalledWith({ where: { id: "b1" }, data: { deletedAt: expect.any(Date) } });
  expect(txBookingDeleteMock).not.toHaveBeenCalled();
});

test("deleteUser sets deletedAt and bans the Supabase Auth account instead of deleting", async () => {
  // ...existing arrangement...
  await deleteUser("u1");
  expect(updateUserByIdBanMock).toHaveBeenCalledWith("u1", { ban_duration: "87600h" });
  expect(prismaUserDeleteMock).not.toHaveBeenCalled();
});

test("restoreUser clears deletedAt and un-bans the account", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  await restoreUser("u1");
  expect(updateUserByIdBanMock).toHaveBeenCalledWith("u1", { ban_duration: "none" });
  expect(prismaWithDeletedUserUpdateMock).toHaveBeenCalledWith({ where: { id: "u1" }, data: { deletedAt: null } });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/admin/actions.test.ts tests/app/admin/user-actions.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement**

In `deleteBooking`, replace `tx.booking.delete(...)` with `tx.booking.update({ where: { id }, data: { deletedAt: new Date() } })` (the live-trip check above it is unchanged — a live trip still can't be soft-deleted either). In `deleteUser`, replace the Supabase Auth delete + Prisma delete pair with: `auth.admin.updateUserById(userId, { ban_duration: "87600h" })` (reuse/extend `src/lib/auth/admin.ts` with a new exported `banUserAccount`/`unbanUserAccount` pair, mirroring `deleteUserAccount`'s shape, rather than growing `deleteUserAccount` itself) followed by `prismaWithDeleted.user.update({ where: { id: userId }, data: { deletedAt: new Date() } })`. Add `restoreBooking`/`restoreUser` as new exported actions, admin-only, each the exact inverse (clear `deletedAt` via `prismaWithDeleted`, and for users also `unbanUserAccount`), each calling `recordAudit` with action `"booking.restore"`/`"user.restore"`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/admin/actions.test.ts tests/app/admin/user-actions.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/admin/actions.ts" "src/app/(portal)/admin/user-actions.ts" src/lib/auth/admin.ts tests/app/admin/actions.test.ts tests/app/admin/user-actions.test.ts
git commit -m "feat: soft-delete bookings/users instead of hard-deleting, add restore actions"
```

---

### Task 6: `/admin/trash` page

**Files:**
- Create: `src/app/(portal)/admin/trash/page.tsx`
- Create: `src/components/admin/trash-page-client.tsx` (client component owning the Restore buttons, mirroring `StaffPageClient`'s action-button pattern)
- Modify: `src/config/nav.ts` (add a `trash` entry to `admin.pages`)
- Test: `tests/app/admin/trash.test.ts`, `tests/components/admin/trash-page-client.test.tsx`

**Interfaces:**
- Consumes: `prismaWithDeleted` (Task 4), `restoreBooking`/`restoreUser` (Task 5).

- [ ] **Step 1: Write the failing tests**

```ts
test("lists soft-deleted bookings and users with a Restore button each", async () => {
  prismaWithDeletedBookingFindManyMock.mockResolvedValue([{ id: "b1", bookingCode: "TP-1", destination: "Bali", deletedAt: new Date() }]);
  prismaWithDeletedUserFindManyMock.mockResolvedValue([{ id: "u1", name: "Marco Dias", role: "staff", deletedAt: new Date() }]);
  render(await Page());
  expect(screen.getByText("Bali")).toBeInTheDocument();
  expect(screen.getByText("Marco Dias")).toBeInTheDocument();
});
```

```tsx
// @vitest-environment jsdom
test("clicking Restore on a booking row calls restoreBooking and refreshes", async () => {
  restoreBookingMock.mockResolvedValue({ success: true });
  render(<TrashPageClient bookings={[{ id: "b1", label: "Bali · TP-1" }]} users={[]} />);
  await userEvent.click(screen.getByRole("button", { name: /restore/i }));
  expect(restoreBookingMock).toHaveBeenCalledWith("b1");
  expect(refreshMock).toHaveBeenCalled();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/admin/trash.test.ts tests/components/admin/trash-page-client.test.tsx`
Expected: FAIL with "Cannot find module"

- [ ] **Step 3: Implement**

`page.tsx` queries `prismaWithDeleted.booking.findMany({ where: { deletedAt: { not: null } } })` and `prismaWithDeleted.user.findMany({ where: { deletedAt: { not: null } } })`, maps to plain row data, passes to `TrashPageClient`. `TrashPageClient` renders two simple lists with a "Restore" button per row, calling `restoreBooking`/`restoreUser` and `router.refresh()` on success (same pattern as `AdminPageClient`'s delete flow, inverted). Add `{ id: "trash", label: "Trash", href: "/admin/trash", icon: "trash-2" }` to `navConfig.admin.pages`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/admin/trash.test.ts tests/components/admin/trash-page-client.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/admin/trash" src/components/admin/trash-page-client.tsx src/config/nav.ts tests/app/admin/trash.test.ts tests/components/admin/trash-page-client.test.tsx
git commit -m "feat: add admin trash page with restore"
```

---

### Task 7: `staffRank` field and admin UI to set it

**Files:**
- Modify: `prisma/schema.prisma` (add `StaffRank` enum and `User.staffRank`)
- Modify: `src/app/(portal)/admin/user-actions.ts` (`UserEditValues`, `UpdateUserInput`, `getUserEditValues`, `updateUser`)
- Modify: `src/components/admin/edit-staff-modal.tsx` (rank `<select>`)
- Test: extend `tests/app/admin/user-actions.test.ts`, `tests/components/admin/edit-staff-modal.test.tsx`

**Interfaces:**
- Produces: `UserEditValues.staffRank: "junior" | "senior" | null` (null for customer accounts), `UpdateUserInput.staffRank?: "junior" | "senior"`. Task 8/9 read `staffRank` directly off the Prisma `User` row.

- [ ] **Step 1: Add the schema field and migrate**

```prisma
enum StaffRank {
  junior
  senior
}

model User {
  // ...existing fields...
  staffRank StaffRank @default(junior) @map("staff_rank")
}
```

Run `npx prisma migrate dev --name add_staff_rank`.

- [ ] **Step 2: Write the failing tests**

```ts
test("getUserEditValues includes staffRank for a staff account", async () => {
  prismaUserFindUniqueMock.mockResolvedValue({ id: "u1", role: "staff", staffRank: "senior", /* ...other fields... */ });
  const result = await getUserEditValues("u1");
  expect(result).toMatchObject({ staffRank: "senior" });
});

test("updateUser writes staffRank only when the account is staff", async () => {
  prismaUserFindUniqueMock.mockResolvedValue({ id: "u1", role: "staff", email: "x@example.com" });
  await updateUser("u1", { name: "A", email: "x@example.com", phone: null, staffRank: "senior" });
  expect(prismaUserUpdateMock).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ staffRank: "senior" }) }));
});
```

```tsx
test("shows a rank select with the current value for a staff account", async () => {
  getUserEditValuesMock.mockResolvedValue({ /* ... */ staffRank: "junior" });
  render(<EditStaffModal staffId="u1" onClose={vi.fn()} onUpdated={vi.fn()} />);
  expect(await screen.findByDisplayValue("Junior")).toBeInTheDocument();
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run tests/app/admin/user-actions.test.ts tests/components/admin/edit-staff-modal.test.tsx`
Expected: FAIL

- [ ] **Step 4: Implement**

Add `staffRank` to `UserEditValues`/`UpdateUserInput`, `getUserEditValues`'s return, and `updateUser`'s `data` object (inside the existing `user.role === "staff"` branch, alongside `region`/`status`/`capacity`). In `EditStaffModal`, add a `<select name="staffRank">` with options "Junior"/"Senior" (`value="junior"`/`"senior"`), `defaultValue={values.staffRank ?? "junior"}`, read via `formData.get("staffRank")` in `handleSubmit`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/app/admin/user-actions.test.ts tests/components/admin/edit-staff-modal.test.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add prisma/schema.prisma "src/app/(portal)/admin/user-actions.ts" src/components/admin/edit-staff-modal.tsx tests/app/admin/user-actions.test.ts tests/components/admin/edit-staff-modal.test.tsx
git commit -m "feat: add staffRank (junior/senior) and let admins set it"
```

---

### Task 8: `staffRank`-aware nav and `/staff/team-overview`

**Files:**
- Modify: `src/app/(portal)/layout.tsx` (select `staffRank`, compute staff `pages`)
- Create: `src/app/(portal)/staff/team-overview/page.tsx`
- Test: extend `tests/app/portal-layout.test.ts` (or equivalent existing layout test), new `tests/app/staff/team-overview.test.ts`

**Interfaces:**
- Consumes: `staffRank` from Task 7.
- Produces: `/staff/team-overview`, reachable only by senior staff (nav hides it for junior staff; the page itself also checks `staffRank` server-side and renders `PortalEmptyState`/redirects for a non-senior caller who navigates there directly, since nav visibility alone is not an auth boundary — matching this codebase's established "middleware/layout gates, pages double-check when it's cheap" posture).

- [ ] **Step 1: Write the failing tests**

```ts
test("staff nav includes Team Overview only when staffRank is senior", async () => {
  // existing layout test arrangement, role = "staff"
  profileFindUniqueMock.mockResolvedValue({ name: "Elena", avatarUrl: null, staffRank: "senior" });
  render(await PortalLayout({ children: <div /> }));
  expect(screen.getByText("Team Overview")).toBeInTheDocument();
});

test("staff nav omits Team Overview for a junior staff member", async () => {
  profileFindUniqueMock.mockResolvedValue({ name: "Marco", avatarUrl: null, staffRank: "junior" });
  render(await PortalLayout({ children: <div /> }));
  expect(screen.queryByText("Team Overview")).not.toBeInTheDocument();
});
```

```ts
test("team-overview lists every staff member's assigned trips and pending checkpoints", async () => {
  getSessionUserIdMock.mockResolvedValue("senior-1");
  // mock the caller's own staffRank lookup as "senior", and userFindMany/bookingFindMany for other staff
  render(await Page());
  expect(screen.getByText(/Marco Dias/)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/portal-layout.test.ts tests/app/staff/team-overview.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement**

Add `staffRank: true` to the layout's `prisma.user.findUnique` `select`. Replace `const { badge, pages } = navConfig[role];` with: for `role === "staff"`, start from `navConfig.staff.pages` and append `{ id: "team-overview", label: "Team Overview", href: "/staff/team-overview", icon: "users" }` only when `profile?.staffRank === "senior"`; for other roles, keep reading `navConfig[role].pages` unchanged. `team-overview/page.tsx`: resolve the caller via `getSessionUserId`, look up their own `staffRank`; if not `"senior"`, render `PortalEmptyState` ("Senior staff only"); otherwise query every `staff` user with their `bookingsAsManager` and pending `checkpoints`, render a read-only list grouped by staff member.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/portal-layout.test.ts tests/app/staff/team-overview.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/layout.tsx" "src/app/(portal)/staff/team-overview" tests/app/portal-layout.test.ts tests/app/staff/team-overview.test.ts
git commit -m "feat: senior-staff-only Team Overview page and nav entry"
```

---

### Task 9: Senior staff can reassign a booking's manager

**Files:**
- Modify: `src/app/(portal)/admin/actions.ts` (`reassignBookingManager`'s auth check)
- Modify: `src/app/(portal)/staff/my-trips/page.tsx` and a small new client control (e.g. `src/components/staff/reassign-control.tsx`)
- Test: extend `tests/app/admin/actions.test.ts`, new `tests/components/staff/reassign-control.test.tsx`

**Interfaces:**
- Consumes: `reassignBookingManager` (existing), `staffRank` (Task 7).
- Produces: nothing new for later tasks (Tasks 16/2 already call `reassignBookingManager` by name, unaffected by this auth widening).

- [ ] **Step 1: Write the failing tests**

```ts
test("reassignBookingManager succeeds for a senior staff caller", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  getUserMock.mockResolvedValue({ data: { user: { id: "staff-1" } } });
  prismaUserFindUniqueMock.mockResolvedValueOnce({ id: "staff-1", role: "staff", staffRank: "senior" }); // caller lookup
  prismaUserFindUniqueMock.mockResolvedValueOnce({ id: "manager-2", role: "staff" }); // findStaffManager lookup
  const result = await reassignBookingManager("b1", "manager-2");
  expect(result).toEqual({ success: true });
});

test("reassignBookingManager is Forbidden for a junior staff caller", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  getUserMock.mockResolvedValue({ data: { user: { id: "staff-1" } } });
  prismaUserFindUniqueMock.mockResolvedValueOnce({ id: "staff-1", role: "staff", staffRank: "junior" });
  const result = await reassignBookingManager("b1", "manager-2");
  expect(result).toEqual({ error: "Forbidden" });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/admin/actions.test.ts`
Expected: FAIL (currently `{ error: "Forbidden" }` for any non-admin)

- [ ] **Step 3: Implement**

Replace `reassignBookingManager`'s `if (!(await isAdminCaller()))` guard with a check that also allows a `staff` caller whose own `User.staffRank === "senior"` (look up the caller's id via `supabase.auth.getUser()` + `prisma.user.findUnique`). Add a small "Reassign" control to `/staff/my-trips/page.tsx`, rendered only when the viewing staff member's own `staffRank === "senior"` (the page already has `getSessionUserId`; add one more `prisma.user.findUnique` for the caller's `staffRank`, and fetch the staff list for the `<select>`'s options) — the control itself is the new `ReassignControl` client component, calling `reassignBookingManager` and `router.refresh()`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/admin/actions.test.ts tests/components/staff/reassign-control.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/admin/actions.ts" "src/app/(portal)/staff/my-trips/page.tsx" src/components/staff/reassign-control.tsx tests/app/admin/actions.test.ts tests/components/staff/reassign-control.test.tsx
git commit -m "feat: let senior staff reassign a booking's manager"
```

---

### Task 10: Mock payment gateway and `recordPayment`

**Files:**
- Create: `src/lib/payments/mock-gateway.ts`
- Create: `src/app/(portal)/admin/payments-actions.ts`
- Test: `tests/lib/payments/mock-gateway.test.ts`, `tests/app/admin/payments-actions.test.ts`

**Interfaces:**
- Produces: `chargeMock({ amount }: { amount: number }): Promise<{ success: true; gatewayTxnId: string }>`; `recordPayment(bookingId: string, amount: number): Promise<{ error: string } | { success: true }>`, admin-only, used by Task 11.

- [ ] **Step 1: Write the failing tests**

```ts
test("chargeMock always succeeds with a mock_ prefixed id", async () => {
  const result = await chargeMock({ amount: 500 });
  expect(result.success).toBe(true);
  expect(result.gatewayTxnId).toMatch(/^mock_/);
});
```

```ts
test("recordPayment is Forbidden for a non-admin caller", async () => {
  getSessionRoleMock.mockResolvedValue("customer");
  expect(await recordPayment("b1", 500)).toEqual({ error: "Forbidden" });
  expect(paymentCreateMock).not.toHaveBeenCalled();
});

test("recordPayment creates a succeeded Payment and recomputes paymentStatus to Paid in Full", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", totalPrice: "500.00" });
  paymentAggregateMock.mockResolvedValue({ _sum: { amount: "500.00" } }); // after this payment is counted
  await recordPayment("b1", 500);
  expect(paymentCreateMock).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ bookingId: "b1", amount: 500, status: "succeeded" }) }));
  expect(bookingUpdateMock).toHaveBeenCalledWith({ where: { id: "b1" }, data: { paymentStatus: "Paid in Full" } });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/lib/payments/mock-gateway.test.ts tests/app/admin/payments-actions.test.ts`
Expected: FAIL with "Cannot find module"

- [ ] **Step 3: Implement**

`chargeMock`: `await Promise.resolve({ success: true as const, gatewayTxnId: `mock_${randomUUID()}` })`. `recordPayment`: admin-only guard, look up the booking's `totalPrice`, call `chargeMock`, `prisma.payment.create({ data: { bookingId, amount, status: "succeeded", gatewayTxnId, paidAt: new Date() } })`, then `prisma.payment.aggregate({ where: { bookingId, status: "succeeded" }, _sum: { amount: true } })` to get the new total paid, derive `paymentStatus` (`"Pending"` if 0, `"Partially Paid"` if `< totalPrice`, `"Paid in Full"` if `>= totalPrice`) and `prisma.booking.update`, then `recordAudit` with action `"payment.record"`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/lib/payments/mock-gateway.test.ts tests/app/admin/payments-actions.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/payments/mock-gateway.ts "src/app/(portal)/admin/payments-actions.ts" tests/lib/payments/mock-gateway.test.ts tests/app/admin/payments-actions.test.ts
git commit -m "feat: add mock payment gateway and recordPayment action"
```

---

### Task 11: Admin "Payments" section on the booking detail modal

**Files:**
- Modify: `src/app/(portal)/admin/actions.ts` (`BookingDetail` gains `payments`, `getBookingDetail` includes them)
- Modify: `src/components/admin/booking-detail-modal.tsx`
- Test: extend `tests/app/admin/actions.test.ts`, `tests/components/admin/booking-detail-modal.test.tsx`

**Interfaces:**
- Consumes: `recordPayment` (Task 10).
- Produces: `BookingDetail.payments: Array<{ id: string; amount: string; paidAt: string | null }>`.

- [ ] **Step 1: Write the failing tests**

```ts
test("getBookingDetail includes the booking's payments, formatted", async () => {
  bookingFindUniqueMock.mockResolvedValue({ /* ...existing fields..., */ payments: [{ id: "p1", amount: "500.00", paidAt: new Date("2026-12-01") }] });
  const result = await getBookingDetail("b1");
  expect(result).toMatchObject({ payments: [{ id: "p1", amount: "$500.00" }] });
});
```

```tsx
test("shows past payments and a Record Payment form", async () => {
  getBookingDetailMock.mockResolvedValue({ /* ... */ payments: [{ id: "p1", amount: "$500.00", paidAt: "2026-12-01T00:00:00.000Z" }] });
  render(<BookingDetailModal bookingId="b1" onClose={vi.fn()} managers={[]} />);
  expect(await screen.findByText("$500.00")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /record payment/i })).toBeInTheDocument();
});

test("submitting the Record Payment form calls recordPayment and refetches", async () => {
  recordPaymentMock.mockResolvedValue({ success: true });
  // ...render, fill amount input, submit...
  expect(recordPaymentMock).toHaveBeenCalledWith("b1", 500);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/admin/actions.test.ts tests/components/admin/booking-detail-modal.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement**

Add `payments: { orderBy: { paidAt: "desc" } }` to `getBookingDetail`'s `include`, map each to `{ id, amount: formatCurrency(payment.amount), paidAt: payment.paidAt?.toISOString() ?? null }`. In `BookingDetailModal`, add a "Payments" panel below "Customer Details": a list of past payments, plus a small inline form (amount input + "Record Payment" button) calling `recordPayment(bookingId, Number(amount))` then refetching `getBookingDetail` on success (same refetch-after-mutation pattern `handleReassign` already uses).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/admin/actions.test.ts tests/components/admin/booking-detail-modal.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/admin/actions.ts" src/components/admin/booking-detail-modal.tsx tests/app/admin/actions.test.ts tests/components/admin/booking-detail-modal.test.tsx
git commit -m "feat: show payment history and a record-payment form on the booking detail modal"
```

---

### Task 12: Customer payment history on `/customer/my-trip`

**Files:**
- Modify: `src/app/(portal)/customer/my-trip/page.tsx`
- Test: extend `tests/app/customer/my-trip.test.ts`

**Interfaces:**
- Consumes: the `Payment` model directly (no new shared helper needed — this is a one-page addition).

- [ ] **Step 1: Write the failing test**

```ts
test("shows real payment history instead of just the paymentStatus label", async () => {
  bookingFindManyMock.mockResolvedValue([{ /* ...existing fields..., */ payments: [{ id: "p1", amount: "500.00", paidAt: new Date("2026-12-01") }] }]);
  render(await Page());
  expect(screen.getByText("$500.00")).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/app/customer/my-trip.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement**

Add `payments: { orderBy: { paidAt: "desc" } }` to the page's existing `prisma.booking.findMany` `include`, render a small "Payment History" list (date + `formatCurrency(amount)`) next to the existing `paymentStatus` badge — additive, the existing badge stays.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/app/customer/my-trip.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/customer/my-trip/page.tsx" tests/app/customer/my-trip.test.ts
git commit -m "feat: show real payment history on the customer's My Trip page"
```

---

### Task 13: Document storage — bucket, `uploadDocument`

**Files:**
- Create: `prisma/setup-storage.ts` (one-time script, not imported by app code)
- Create: `src/app/(portal)/admin/documents-actions.ts`
- Test: `tests/app/admin/documents-actions.test.ts`

**Interfaces:**
- Produces: `uploadDocument(bookingId: string, type: "flight" | "hotel" | "excursion", title: string, formData: FormData): Promise<{ error: string } | { success: true }>`, admin-only, used by Task 14's upload UI.

- [ ] **Step 1: Write the failing test**

```ts
test("uploadDocument is Forbidden for a non-admin caller", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  const fd = new FormData();
  fd.set("file", new File(["x"], "ticket.pdf", { type: "application/pdf" }));
  expect(await uploadDocument("b1", "flight", "E-Ticket", fd)).toEqual({ error: "Forbidden" });
  expect(storageUploadMock).not.toHaveBeenCalled();
});

test("uploadDocument uploads to Storage and creates a Document row with the storage path", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  storageUploadMock.mockResolvedValue({ data: { path: "bookings/b1/uuid-ticket.pdf" }, error: null });
  const fd = new FormData();
  fd.set("file", new File(["x"], "ticket.pdf", { type: "application/pdf" }));
  await uploadDocument("b1", "flight", "E-Ticket", fd);
  expect(documentCreateMock).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ bookingId: "b1", type: "flight", title: "E-Ticket", fileUrl: "bookings/b1/uuid-ticket.pdf" }),
  }));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/app/admin/documents-actions.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement**

`prisma/setup-storage.ts`: a short script using the service-role Supabase client (reusing the pattern in `src/lib/auth/admin.ts`'s `createAdminClient`) to call `supabase.storage.createBucket("documents", { public: false })`, run once via `npx tsx prisma/setup-storage.ts` (documented in a comment at the top of the file, not run automatically by anything). `uploadDocument`: admin-only guard, read the `File` from `formData.get("file")`, upload via a service-role Supabase client to `documents/bookings/${bookingId}/${randomUUID()}-${file.name}`, on success create the `Document` row with `fileUrl` set to the returned storage path, then `recordAudit` with action `"document.upload"`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/app/admin/documents-actions.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add prisma/setup-storage.ts "src/app/(portal)/admin/documents-actions.ts" tests/app/admin/documents-actions.test.ts
git commit -m "feat: add real document upload to Supabase Storage"
```

---

### Task 14: Signed URLs everywhere a document is linked, plus admin upload UI

**Files:**
- Modify: `src/app/(portal)/customer/wallet/page.tsx`
- Modify: `src/app/(portal)/staff/vouchers/page.tsx`
- Modify: `src/components/admin/booking-detail-modal.tsx` (add an "Upload Document" form)
- Test: extend `tests/app/customer/wallet.test.ts`, `tests/app/staff/vouchers.test.ts`, `tests/components/admin/booking-detail-modal.test.tsx`

**Interfaces:**
- Consumes: `Document.fileUrl` as a storage path (Task 13), `uploadDocument` (Task 13).

- [ ] **Step 1: Write the failing tests**

```ts
test("wallet links to a signed URL, not the raw storage path", async () => {
  documentFindManyMock.mockResolvedValue([{ id: "d1", type: "flight", title: "E-Ticket", fileUrl: "bookings/b1/x.pdf", booking: { destination: "Zurich", packageName: "Alpine" } }]);
  createSignedUrlMock.mockResolvedValue({ data: { signedUrl: "https://signed.example/x" }, error: null });
  render(await Page());
  expect(screen.getByRole("link", { name: /E-Ticket/ })).toHaveAttribute("href", "https://signed.example/x");
});
```

(Same shape for `/staff/vouchers`.)

```tsx
test("uploading a document calls uploadDocument with the selected file", async () => {
  uploadDocumentMock.mockResolvedValue({ success: true });
  // render BookingDetailModal, fill type/title/file inputs, submit the Upload form
  expect(uploadDocumentMock).toHaveBeenCalled();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/customer/wallet.test.ts tests/app/staff/vouchers.test.ts tests/components/admin/booking-detail-modal.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement**

In both `wallet/page.tsx` and `vouchers/page.tsx`, after fetching documents, call a small new shared helper `src/lib/documents/signed-url.ts`'s `getSignedDocumentUrl(path: string): Promise<string | null>` (wraps `supabase.storage.from("documents").createSignedUrl(path, 3600)`, using the existing service-role client since these are Server Components with no end-user Supabase session needed for this) for each document, in parallel (`Promise.all`), and render the `<a href>` with the signed URL (falling back to `"#"` and a disabled look if signing fails, rather than throwing). Add an "Upload Document" form to `BookingDetailModal` (type `<select>`, title input, file input, submit button) calling `uploadDocument` as a Server Action with `FormData` built from the form directly (`<form action={...}>` or a manual `FormData` from the submit event, matching whichever is less disruptive to the modal's existing fetch-based pattern), then refetching `getBookingDetail`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/customer/wallet.test.ts tests/app/staff/vouchers.test.ts tests/components/admin/booking-detail-modal.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/customer/wallet/page.tsx" "src/app/(portal)/staff/vouchers/page.tsx" src/components/admin/booking-detail-modal.tsx src/lib/documents/signed-url.ts tests/app/customer/wallet.test.ts tests/app/staff/vouchers.test.ts tests/components/admin/booking-detail-modal.test.tsx
git commit -m "feat: serve documents via signed URLs, add admin upload UI"
```

---

### Task 15: `sendEmail` helper

**Files:**
- Modify: `package.json` (add `nodemailer`, `@types/nodemailer`)
- Create: `src/lib/email/send.ts`
- Modify: `.env.example` (add the 5 SMTP vars, empty)
- Test: `tests/lib/email/send.test.ts`

**Interfaces:**
- Produces: `sendEmail({ to, subject, html }: { to: string; subject: string; html: string }): Promise<void>`, used by Tasks 16 and 17.

- [ ] **Step 1: Install the dependency**

Run: `npm install nodemailer && npm install -D @types/nodemailer`

- [ ] **Step 2: Write the failing test**

```ts
const sendMailMock = vi.fn();
const createTransportMock = vi.fn(() => ({ sendMail: sendMailMock }));
vi.mock("nodemailer", () => ({ default: { createTransport: createTransportMock } }));

test("sendEmail builds a transport from SMTP_* env vars and sends", async () => {
  process.env.SMTP_HOST = "smtp.example.com";
  process.env.SMTP_PORT = "587";
  process.env.SMTP_USER = "user";
  process.env.SMTP_PASS = "pass";
  process.env.SMTP_FROM = "noreply@travelpro.demo";
  const { sendEmail } = await import("@/lib/email/send");
  await sendEmail({ to: "a@example.com", subject: "Hi", html: "<p>Hi</p>" });
  expect(sendMailMock).toHaveBeenCalledWith(expect.objectContaining({ to: "a@example.com", from: "noreply@travelpro.demo", subject: "Hi", html: "<p>Hi</p>" }));
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/lib/email/send.test.ts`
Expected: FAIL with "Cannot find module '@/lib/email/send'"

- [ ] **Step 4: Implement `src/lib/email/send.ts`**

`nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT), auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } })`, then `transport.sendMail({ from: process.env.SMTP_FROM, to, subject, html })`. Add `SMTP_HOST=`, `SMTP_PORT=`, `SMTP_USER=`, `SMTP_PASS=`, `SMTP_FROM=`, `CRON_SECRET=` (empty) to `.env.example`.

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/lib/email/send.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/lib/email/send.ts .env.example tests/lib/email/send.test.ts
git commit -m "feat: add sendEmail helper over nodemailer/SMTP"
```

---

### Task 16: Wire booking-created and manager-changed emails

**Files:**
- Modify: `src/app/(portal)/admin/actions.ts` (`createBooking`, `updateBooking`, `reassignBookingManager`)
- Test: extend `tests/app/admin/actions.test.ts`

**Interfaces:**
- Consumes: `sendEmail` (Task 15).

- [ ] **Step 1: Write the failing tests**

```ts
test("createBooking emails the customer on success", async () => {
  // ...existing success arrangement...
  await createBooking(validInput);
  expect(sendEmailMock).toHaveBeenCalledWith(expect.objectContaining({ to: validInput.customerEmail, subject: expect.stringContaining(validInput.destination) }));
});

test("updateBooking emails the new manager only when managerId actually changed", async () => {
  prismaBookingFindUniqueMock.mockResolvedValueOnce({ managerId: "old-manager" }); // before-update lookup
  // ...update to managerId "new-manager"...
  await updateBooking("b1", { ...validUpdateInput, managerId: "new-manager" });
  expect(sendEmailMock).toHaveBeenCalled();
});

test("updateBooking does not email when managerId is unchanged", async () => {
  prismaBookingFindUniqueMock.mockResolvedValueOnce({ managerId: "same-manager" });
  await updateBooking("b1", { ...validUpdateInput, managerId: "same-manager" });
  expect(sendEmailMock).not.toHaveBeenCalled();
});

test("reassignBookingManager emails the newly assigned manager", async () => {
  await reassignBookingManager("b1", "manager-2");
  expect(sendEmailMock).toHaveBeenCalled();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/admin/actions.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement**

In `createBooking`, after the booking is created, `await sendEmail({ to: input.customerEmail, subject: `Your trip to ${input.destination} is booked!`, html: ... })`. In `updateBooking`, fetch the booking's current `managerId` **before** the update (`const before = await prisma.booking.findUnique({ where: { id: bookingId }, select: { managerId: true } });`), perform the update as today, then only if `before?.managerId !== input.managerId`, look up the new manager's email and `sendEmail(...)`. In `reassignBookingManager`, after the update, look up the new manager's email and `sendEmail(...)` unconditionally (this function's whole purpose is a manager change). Wrap each `sendEmail` call in `try { } catch { }` so an SMTP failure never turns a successful booking mutation into an error response (matching this codebase's existing posture of not letting a secondary side-effect block the primary write — same reasoning as `createUserWithRole`'s own try/catch in `createBooking`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/admin/actions.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/admin/actions.ts" tests/app/admin/actions.test.ts
git commit -m "feat: email the customer on booking, and staff on manager assignment"
```

---

### Task 17: Checkpoint reminder cron endpoint

**Files:**
- Modify: `prisma/schema.prisma` (add `Checkpoint.reminderSentAt`)
- Create: `src/app/api/cron/checkpoint-reminders/route.ts`
- Test: `tests/app/api/cron/checkpoint-reminders.test.ts`

**Interfaces:**
- Consumes: `sendEmail` (Task 15).

- [ ] **Step 1: Add the schema field and migrate**

```prisma
model Checkpoint {
  // ...existing fields...
  reminderSentAt DateTime? @map("reminder_sent_at")
}
```

Run `npx prisma migrate dev --name add_checkpoint_reminder_sent_at`.

- [ ] **Step 2: Write the failing tests**

```ts
test("rejects a request without a valid CRON_SECRET", async () => {
  process.env.CRON_SECRET = "right-secret";
  const req = new Request("http://localhost/api/cron/checkpoint-reminders", { method: "POST", headers: { Authorization: "Bearer wrong" } });
  const res = await POST(req);
  expect(res.status).toBe(401);
  expect(checkpointFindManyMock).not.toHaveBeenCalled();
});

test("emails each due checkpoint's customer and sets reminderSentAt", async () => {
  process.env.CRON_SECRET = "right-secret";
  checkpointFindManyMock.mockResolvedValue([{ id: "cp1", taskDescription: "Airport pickup", booking: { customer: { email: "a@example.com" } } }]);
  const req = new Request("http://localhost/api/cron/checkpoint-reminders", { method: "POST", headers: { Authorization: "Bearer right-secret" } });
  await POST(req);
  expect(sendEmailMock).toHaveBeenCalledWith(expect.objectContaining({ to: "a@example.com" }));
  expect(checkpointUpdateMock).toHaveBeenCalledWith({ where: { id: "cp1" }, data: { reminderSentAt: expect.any(Date) } });
});

test("only queries checkpoints due in the next 24h, not completed, not already reminded", async () => {
  checkpointFindManyMock.mockResolvedValue([]);
  const req = new Request("http://localhost/api/cron/checkpoint-reminders", { method: "POST", headers: { Authorization: "Bearer right-secret" } });
  await POST(req);
  expect(checkpointFindManyMock).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ isCompleted: false, reminderSentAt: null, scheduledTime: expect.objectContaining({ gte: expect.any(Date), lte: expect.any(Date) }) }),
  }));
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run tests/app/api/cron/checkpoint-reminders.test.ts`
Expected: FAIL with "Cannot find module"

- [ ] **Step 4: Implement**

Read the `Authorization` header, strip a `"Bearer "` prefix, compare its length to `process.env.CRON_SECRET`'s length first (return 401 immediately on mismatch), then `crypto.timingSafeEqual(Buffer.from(header), Buffer.from(secret))`; 401 on any failure. On success, query `prisma.checkpoint.findMany({ where: { isCompleted: false, reminderSentAt: null, scheduledTime: { gte: new Date(), lte: new Date(Date.now() + 24 * 60 * 60 * 1000) } }, include: { booking: { include: { customer: true } } } })`, for each: `sendEmail(...)` then `prisma.checkpoint.update({ where: { id }, data: { reminderSentAt: new Date() } })`, return `NextResponse.json({ sent: checkpoints.length })`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/app/api/cron/checkpoint-reminders.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add prisma/schema.prisma "src/app/api/cron/checkpoint-reminders" tests/app/api/cron/checkpoint-reminders.test.ts
git commit -m "feat: add checkpoint reminder cron endpoint"
```

---

### Task 18: Reports date-range filter and per-manager table

**Files:**
- Modify: `src/app/(portal)/admin/reports/page.tsx`
- Create: `src/components/admin/manager-performance-table.tsx`
- Test: extend `tests/app/admin/reports.test.ts`, new `tests/components/admin/manager-performance-table.test.tsx`

**Interfaces:**
- Produces: nothing new for later tasks.

- [ ] **Step 1: Write the failing tests**

```ts
test("filters the revenue figures to bookings created within ?from/?to", async () => {
  await Page({ searchParams: { from: "2026-01-01", to: "2026-06-30" } });
  expect(bookingFindManyMock).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ createdAt: { gte: new Date("2026-01-01"), lte: new Date("2026-06-30") } }),
  }));
});
```

```tsx
test("renders one row per manager with booking count and revenue total", () => {
  render(<ManagerPerformanceTable rows={[{ managerName: "Elena Rostova", bookingCount: 3, revenueTotal: "$12,000" }]} />);
  expect(screen.getByText("Elena Rostova")).toBeInTheDocument();
  expect(screen.getByText("$12,000")).toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/admin/reports.test.ts tests/components/admin/manager-performance-table.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement**

Add a `from`/`to` date-input pair (same pattern as the booking modals' date inputs) above the existing KPI row, submitting via a plain `<form method="get">` so the filter lives in the URL. When present, merge `{ createdAt: { gte: new Date(from), lte: new Date(to) } }` into the existing `prisma.booking.findMany`'s `where` (currently unfiltered — add a `where` clause). Group `paidBookings` by `managerId` (reusing the existing `bookingCountsByCustomer`-style `Map` pattern already in this file) to build `ManagerPerformanceTable`'s rows, rendered below `TopDestinations`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/admin/reports.test.ts tests/components/admin/manager-performance-table.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/admin/reports/page.tsx" src/components/admin/manager-performance-table.tsx tests/app/admin/reports.test.ts tests/components/admin/manager-performance-table.test.tsx
git commit -m "feat: add date-range filter and per-manager table to Reports"
```

---

### Task 19: CSV export route

**Files:**
- Create: `src/app/api/admin/reports/export/route.ts`
- Modify: `src/app/(portal)/admin/reports/page.tsx` (point the existing "Export CSV" button at it)
- Test: `tests/app/api/admin/reports/export.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
test("returns 403 for a non-admin session", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  const res = await GET(new Request("http://localhost/api/admin/reports/export"));
  expect(res.status).toBe(403);
});

test("streams a CSV with one row per booking", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  bookingFindManyMock.mockResolvedValue([{ bookingCode: "TP-1", destination: "Bali", totalPrice: "500.00", paymentStatus: "Paid in Full", createdAt: new Date("2026-01-01") }]);
  const res = await GET(new Request("http://localhost/api/admin/reports/export"));
  const text = await res.text();
  expect(text).toContain("TP-1");
  expect(res.headers.get("Content-Type")).toContain("text/csv");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/app/api/admin/reports/export.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement**

`GET` checks `getSessionRole` directly (this path isn't covered by `middleware.ts`'s matcher), returns 403 on non-admin. Otherwise reads the same optional `from`/`to` query params as Task 18, queries bookings, builds a CSV string (header row: `Booking Code,Destination,Total Price,Payment Status,Created At`; one line per booking, values comma-escaped if they contain a comma), returns it as `new NextResponse(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": "attachment; filename=bookings.csv" } })`. Point the existing "Export CSV" button at `/api/admin/reports/export` (as an `<a href>`, replacing the bare `<button>`, so the browser's native download kicks in — carry forward the current `from`/`to` query params into the link's href).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/app/api/admin/reports/export.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/api/admin/reports/export" "src/app/(portal)/admin/reports/page.tsx" tests/app/api/admin/reports/export.test.ts
git commit -m "feat: add CSV export for bookings report"
```

---

### Task 20: Staff-page search

**Files:**
- Modify: `src/lib/admin/booking-search.ts` (rename `customerSearchFilter` → `accountSearchFilter`)
- Modify: `src/app/(portal)/admin/customers/page.tsx` (use the renamed import)
- Modify: `src/app/(portal)/admin/staff/page.tsx` (accept `searchParams.q`, filter)
- Modify: `src/components/portal-shell.tsx` (add `/admin/staff` to `SEARCHABLE_PATHS`)
- Test: extend `tests/lib/admin/booking-search.test.ts`, `tests/app/admin/staff.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
test("accountSearchFilter matches name or email (renamed from customerSearchFilter)", () => {
  expect(accountSearchFilter("sarah")).toEqual({ OR: [{ name: { contains: "sarah", mode: "insensitive" } }, { email: { contains: "sarah", mode: "insensitive" } }] });
});
```

```ts
test("staff page filters by ?q= against name/email", async () => {
  await Page({ searchParams: { q: "elena" } });
  expect(userFindManyMock).toHaveBeenCalledWith(expect.objectContaining({
    where: { role: "staff", OR: [{ name: { contains: "elena", mode: "insensitive" } }, { email: { contains: "elena", mode: "insensitive" } }] },
  }));
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/lib/admin/booking-search.test.ts tests/app/admin/staff.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement**

Rename the function and its one call site. Add `searchParams: { q?: string | string[] }` to the Staff page's `Page` props, `parseSearchQuery(searchParams.q)`, merge `accountSearchFilter(q)` into the existing `where: { role: "staff" }` when `q` is present. Add `"/admin/staff"` to `SEARCHABLE_PATHS` in `portal-shell.tsx`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/lib/admin/booking-search.test.ts tests/app/admin/staff.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/admin/booking-search.ts "src/app/(portal)/admin/customers/page.tsx" "src/app/(portal)/admin/staff/page.tsx" src/components/portal-shell.tsx tests/lib/admin/booking-search.test.ts tests/app/admin/staff.test.ts
git commit -m "feat: add search to the admin Staff page"
```

---

### Task 21: Admin calendar

**Files:**
- Create: `src/components/shared/month-calendar.tsx`
- Create: `src/app/(portal)/admin/calendar/page.tsx`
- Modify: `src/config/nav.ts` (add a `calendar` entry to `admin.pages`)
- Test: `tests/components/shared/month-calendar.test.tsx`, `tests/app/admin/calendar.test.ts`

**Interfaces:**
- Produces: `MonthCalendar(props: { month: Date; events: Array<{ date: string; label: string }> }): JSX.Element`, reused as-is by Task 22.

- [ ] **Step 1: Write the failing tests**

```tsx
test("renders a dot/label for each event on its day", () => {
  render(<MonthCalendar month={new Date("2026-01-01")} events={[{ date: "2026-01-15", label: "Bali departs" }]} />);
  expect(screen.getByText("Bali departs")).toBeInTheDocument();
});
```

```ts
test("plots every booking's start date and every pending checkpoint's scheduled time", async () => {
  bookingFindManyMock.mockResolvedValue([{ id: "b1", destination: "Bali", startDate: new Date("2026-01-15") }]);
  checkpointFindManyMock.mockResolvedValue([{ id: "c1", taskDescription: "Pickup", scheduledTime: new Date("2026-01-16") }]);
  render(await Page());
  expect(screen.getByText(/Bali/)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/components/shared/month-calendar.test.tsx tests/app/admin/calendar.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement**

`MonthCalendar`: a plain 7-column CSS grid for the given month, one cell per day, each showing the `label`s of events whose `date` falls on it (group `events` by date in a `Map` once, render from that). `calendar/page.tsx`: query all bookings (`startDate`, `destination`) and all pending checkpoints (`scheduledTime`, `taskDescription`), map both into `{ date, label }`, pass to `MonthCalendar`. Add `{ id: "calendar", label: "Calendar", href: "/admin/calendar", icon: "calendar-days" }` to `navConfig.admin.pages`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/components/shared/month-calendar.test.tsx tests/app/admin/calendar.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/shared/month-calendar.tsx "src/app/(portal)/admin/calendar" src/config/nav.ts tests/components/shared/month-calendar.test.tsx tests/app/admin/calendar.test.ts
git commit -m "feat: add admin calendar view"
```

---

### Task 22: Staff calendar

**Files:**
- Create: `src/app/(portal)/staff/calendar/page.tsx`
- Modify: `src/config/nav.ts` (add a `calendar` entry to `staff.pages`)
- Test: `tests/app/staff/calendar.test.ts`

**Interfaces:**
- Consumes: `MonthCalendar` (Task 21).

- [ ] **Step 1: Write the failing test**

```ts
test("plots only this staff member's own bookings and checkpoints", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  bookingFindManyMock.mockResolvedValue([{ id: "b1", destination: "Zurich", startDate: new Date("2026-01-16") }]);
  checkpointFindManyMock.mockResolvedValue([]);
  render(await Page());
  expect(bookingFindManyMock).toHaveBeenCalledWith(expect.objectContaining({ where: { managerId: "staff-1" } }));
  expect(screen.getByText(/Zurich/)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/app/staff/calendar.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement**

Same shape as Task 21's page, scoped via `getSessionUserId()` to `where: { managerId: userId }` / `where: { staffId: userId, isCompleted: false }`. Add the nav entry to `navConfig.staff.pages`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/app/staff/calendar.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/staff/calendar" src/config/nav.ts tests/app/staff/calendar.test.ts
git commit -m "feat: add staff calendar view"
```

---

### Task 23: Self-service password reset

**Files:**
- Create: `src/app/forgot-password/page.tsx` + `actions.ts`
- Create: `src/app/reset-password/page.tsx` + `actions.ts`
- Modify: `src/middleware.ts` (matcher + public-route handling)
- Modify: `src/app/login/page.tsx` (add the link)
- Test: `tests/app/forgot-password/actions.test.ts`, `tests/app/reset-password/actions.test.ts`, extend `tests/middleware.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
test("requestPasswordReset calls resetPasswordForEmail with the right redirect", async () => {
  await requestPasswordReset("a@example.com");
  expect(resetPasswordForEmailMock).toHaveBeenCalledWith("a@example.com", { redirectTo: expect.stringContaining("/reset-password") });
});
```

```ts
test("submitNewPassword calls auth.updateUser with the new password", async () => {
  await submitNewPassword("newSecret123");
  expect(updateUserMock).toHaveBeenCalledWith({ password: "newSecret123" });
});
```

```ts
test("middleware treats /forgot-password and /reset-password like /login (public, redirects away if signed in)", async () => {
  getSessionRoleMock.mockResolvedValue("customer");
  const response = await middleware(buildRequest("/forgot-password"));
  expect(response.headers.get("location")).toContain("/customer/my-trip");
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/forgot-password/actions.test.ts tests/app/reset-password/actions.test.ts tests/middleware.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement**

`forgot-password/actions.ts`'s `requestPasswordReset(email: string)`: `supabase.auth.resetPasswordForEmail(email, { redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/reset-password` })`. `forgot-password/page.tsx`: a single email-input form matching `login/page.tsx`'s card styling. `reset-password/actions.ts`'s `submitNewPassword(password: string)`: `supabase.auth.updateUser({ password })`, then `redirect("/login")`. `reset-password/page.tsx`: a single new-password form, same card styling. In `middleware.ts`, add both paths to the `config.matcher` array and to the `pathname === "/login" || pathname === "/register"` condition (extend it to include these two). In `login/page.tsx`, add a "Forgot password?" link next to the password field, to `/forgot-password`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/forgot-password/actions.test.ts tests/app/reset-password/actions.test.ts tests/middleware.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/forgot-password src/app/reset-password src/middleware.ts src/app/login/page.tsx tests/app/forgot-password tests/app/reset-password tests/middleware.test.ts
git commit -m "feat: add self-service password reset"
```

---

### Task 24: `sendMessage`/`markThreadRead` actions, plus Realtime setup

**Files:**
- Create: `src/app/(portal)/shared/messages-actions.ts`
- Create: `prisma/setup-realtime.sql` (documented one-time SQL, not run by app code)
- Test: `tests/app/shared/messages-actions.test.ts`

**Interfaces:**
- Produces: `sendMessage(bookingId: string, text: string): Promise<{ error: string } | { success: true }>`, `markThreadRead(bookingId: string): Promise<void>`, `getThreadMessages(bookingId: string): Promise<Array<{ id: string; senderId: string; text: string; createdAt: string }> | { error: string }>`, used by Task 25's client component.

- [ ] **Step 1: Write the failing tests**

```ts
test("sendMessage is Forbidden for a caller who is neither the booking's customer nor its manager", async () => {
  getSessionUserIdMock.mockResolvedValue("outsider-1");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", customerId: "cust-1", managerId: "staff-1" });
  expect(await sendMessage("b1", "hi")).toEqual({ error: "Forbidden" });
  expect(messageCreateMock).not.toHaveBeenCalled();
});

test("sendMessage from the customer sets the manager as receiver", async () => {
  getSessionUserIdMock.mockResolvedValue("cust-1");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", customerId: "cust-1", managerId: "staff-1" });
  await sendMessage("b1", "hi");
  expect(messageCreateMock).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ senderId: "cust-1", receiverId: "staff-1", messageText: "hi" }) }));
});

test("getThreadMessages is Forbidden for a staff caller who doesn't manage this booking", async () => {
  getSessionUserIdMock.mockResolvedValue("other-staff");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", customerId: "cust-1", managerId: "staff-1" });
  expect(await getThreadMessages("b1")).toEqual({ error: "Forbidden" });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/shared/messages-actions.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement**

All three actions: resolve the caller's id via `getSessionUserId()`, look up the booking's `customerId`/`managerId`, return `{ error: "Forbidden" }` unless the caller is one of those two. `sendMessage`: infer `receiverId` as "the other one", `prisma.message.create`. `markThreadRead`: `prisma.message.updateMany({ where: { bookingId, receiverId: callerId, isRead: false }, data: { isRead: true } })`. `getThreadMessages`: `prisma.message.findMany({ where: { bookingId }, orderBy: { createdAt: "asc" } })`, mapped to the plain shape above. Write `prisma/setup-realtime.sql` with the exact SQL from this plan's Global Constraints section (RLS policy + `ALTER PUBLICATION`), with a comment explaining it must be run once against the Supabase database (psql or the SQL editor), not by app code.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/shared/messages-actions.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/shared/messages-actions.ts" prisma/setup-realtime.sql tests/app/shared/messages-actions.test.ts
git commit -m "feat: add scoped sendMessage/markThreadRead/getThreadMessages actions"
```

---

### Task 25: Real-time `MessageThread` component

**Files:**
- Create: `src/components/chat/message-thread.tsx`
- Test: `tests/components/chat/message-thread.test.tsx`

**Interfaces:**
- Consumes: `sendMessage`, `markThreadRead`, `getThreadMessages` (Task 24).
- Produces: `MessageThread(props: { bookingId: string; currentUserId: string; initialMessages: Array<{ id: string; senderId: string; text: string; createdAt: string }> }): JSX.Element`, used by Task 26.

- [ ] **Step 1: Write the failing tests**

```tsx
// @vitest-environment jsdom
test("renders initial messages and calls markThreadRead on mount", () => {
  render(<MessageThread bookingId="b1" currentUserId="cust-1" initialMessages={[{ id: "m1", senderId: "staff-1", text: "Hi there", createdAt: "2026-12-18T00:00:00.000Z" }]} />);
  expect(screen.getByText("Hi there")).toBeInTheDocument();
  expect(markThreadReadMock).toHaveBeenCalledWith("b1");
});

test("submitting the send box calls sendMessage and clears the input", async () => {
  sendMessageMock.mockResolvedValue({ success: true });
  render(<MessageThread bookingId="b1" currentUserId="cust-1" initialMessages={[]} />);
  await userEvent.type(screen.getByRole("textbox"), "hello");
  await userEvent.click(screen.getByRole("button", { name: /send/i }));
  expect(sendMessageMock).toHaveBeenCalledWith("b1", "hello");
});

test("subscribes to a Supabase Realtime channel scoped to this booking's messages", () => {
  render(<MessageThread bookingId="b1" currentUserId="cust-1" initialMessages={[]} />);
  expect(channelMock).toHaveBeenCalledWith(expect.stringContaining("b1"));
  expect(onMock).toHaveBeenCalledWith("postgres_changes", expect.objectContaining({ event: "INSERT", table: "messages", filter: expect.stringContaining("bookingId=eq.b1") }), expect.any(Function));
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/components/chat/message-thread.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement**

A client component: local `messages` state seeded from `initialMessages`; on mount, call `markThreadRead(bookingId)` once; a `createBrowserClient()` subscription (`src/lib/supabase/client.ts`'s existing helper) — `.channel(`messages-${bookingId}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `bookingId=eq.${bookingId}` }, (payload) => appendToState(payload.new)).subscribe()`, unsubscribed on unmount; a send box calling `sendMessage(bookingId, text)` on submit, clearing the input on success; render each message right-aligned if `senderId === currentUserId`, left-aligned otherwise (plain chat-bubble styling, matching this codebase's existing rounded-2xl/slate-50 card conventions).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/components/chat/message-thread.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/chat/message-thread.tsx tests/components/chat/message-thread.test.tsx
git commit -m "feat: add real-time MessageThread component"
```

---

### Task 26: Wire `MessageThread` into `/customer/manager` and `/staff/inbox`

**Files:**
- Modify: `src/app/(portal)/customer/manager/page.tsx`
- Modify: `src/app/(portal)/staff/inbox/page.tsx`
- Test: extend `tests/app/customer/manager.test.ts`, `tests/app/staff/inbox.test.ts`

**Interfaces:**
- Consumes: `MessageThread` (Task 25), `getThreadMessages` (Task 24).

- [ ] **Step 1: Write the failing tests**

```ts
test("customer manager page renders a MessageThread for the active booking", async () => {
  bookingFindManyMock.mockResolvedValue([{ id: "b1", destination: "Zurich", manager: { /* ... */ } }]);
  getThreadMessagesMock.mockResolvedValue([]);
  render(await Page());
  expect(screen.getByRole("textbox")).toBeInTheDocument(); // the thread's send box
});
```

```ts
test("staff inbox lists a thread entry per managed customer and opens a MessageThread for the selected one", async () => {
  bookingFindManyMock.mockResolvedValue([{ id: "b1", customer: { name: "Sarah Jenkins" }, destination: "Zurich" }]);
  render(await Page());
  expect(screen.getByText("Sarah Jenkins")).toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/customer/manager.test.ts tests/app/staff/inbox.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement**

`/customer/manager`: keep the existing manager-contact-info block unchanged; below it, call `getThreadMessages(active.id)` and render `<MessageThread bookingId={active.id} currentUserId={userId} initialMessages={...} />` (the server component already resolves `userId`/`active`, so this is additive, not a rewrite). `/staff/inbox`: this one is a genuine restructure — since a single page now needs client-side "pick a thread" state, split it into a thin server page (fetches the booking list + each thread's unread count/last message, scoped to `managerId: userId` as today) handing off to a new client component `src/components/staff/inbox-client.tsx` that renders the thread list on the left and the selected thread's `MessageThread` on the right (fetching that thread's messages via `getThreadMessages` on selection, client-side).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/customer/manager.test.ts tests/app/staff/inbox.test.ts tests/components/staff/inbox-client.test.tsx`
Expected: PASS

- [ ] **Step 5: Run the full suite**

Run: `npx vitest run`
Expected: PASS — this is the plan's last task, so this is the final full-suite confirmation before `tsc --noEmit`.

- [ ] **Step 6: Commit**

```bash
git add "src/app/(portal)/customer/manager/page.tsx" "src/app/(portal)/staff/inbox" src/components/staff/inbox-client.tsx tests/app/customer/manager.test.ts tests/app/staff/inbox.test.ts tests/components/staff/inbox-client.test.tsx
git commit -m "feat: replace contact cards with real-time chat on customer manager and staff inbox pages"
```
