# Admin CRUD & Delete Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the admin full View/Edit/Delete control over Trips, Staff, and Customers, with one universal rule — nothing tied to a "live" trip (`tripStatus` of `"Boarding Soon"` or `"In Progress"`) can be deleted — and no archive/soft-delete layer.

**Architecture:** New Prisma cascade rules let a single `delete` call remove a booking's or a user's dependent records. New admin-only server actions (`updateBooking`/`deleteBooking` in the existing `actions.ts`, `updateUser`/`deleteUser`/`getUserEditValues`/`getCustomerProfile` in a new `user-actions.ts`) do the writes, each re-checking the live-trip rule inside a `$transaction` immediately before any delete. New Edit modals mirror the existing `NewBookingModal`/`InviteStaffForm` pattern. The Customers page is restructured from one card per booking to one row per customer account.

**Tech Stack:** Next.js 14 App Router, Prisma/Postgres, Supabase Auth (service-role admin client), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-18-admin-crud-delete-design.md`

## Global Constraints

- Live-trip statuses are exactly `"Boarding Soon"` and `"In Progress"` (string literals, matching `tripStatusBadgeClassName` and the existing `LIVE_TRIP_STATUSES` local const in `overview/page.tsx`).
- No archive, soft-delete, or restore — every delete is a real, permanent `prisma...delete(...)`.
- `Booking.manager` never cascades. Deleting a staff member nulls `managerId` on their other bookings first; it never deletes a booking.
- Deleting an account (staff or customer): delete the Supabase Auth user **before** the Prisma `User` row.
- Updating an account's email: update the Prisma row **before** the Supabase Auth email; on an Auth failure, revert the Prisma email back to its prior value.
- Every live-trip check happens inside the same `prisma.$transaction` as the delete it guards — never as an earlier, separate query.
- Every new/changed server action starts with the existing `isAdminCaller()` check (or an equivalent for `user-actions.ts`) and returns `{ error: "Forbidden" }` for a non-admin caller, before touching the database.
- Editable fields, exactly:
  - Booking: `destination`, `packageName`, `startDate`, `endDate`, `guests`, `totalPrice`, `paymentStatus`, `tripStatus`, `managerId`. Never `customerId` or `bookingCode`.
  - Staff: `name`, `email`, `phone`, `region`, `status`, `capacity`. Never `rating`.
  - Customer: `name`, `email`, `phone` only.

## Review Focus

- Deleting a booking whose `tripStatus` is `"Boarding Soon"` or `"In Progress"` must be blocked with an error, not silently skipped or partially applied. (Task 6)
- Deleting a staff member or a customer who has any booking with a live `tripStatus` must be blocked the same way. (Task 9)
- Deleting a staff member with only non-live bookings must null `managerId` on those bookings, never delete them. (Task 9)
- Changing a user's email must keep Prisma and Supabase Auth in sync, including reverting the Prisma change if the Supabase Auth update fails. (Task 9)
- After the Customers page switches from booking-field search to customer name/email search, a `?q=` with no matches must still render a correct empty state (not the old "No customer bookings yet" copy, which no longer fits an account-centric page). (Task 12)

---

### Task 1: Shared live-trip-status helper

**Files:**
- Create: `src/lib/admin/live-trip-status.ts`
- Modify: `src/app/(portal)/admin/overview/page.tsx` (replace its local `LIVE_TRIP_STATUSES` const with this import)
- Test: `tests/lib/admin/live-trip-status.test.ts`

**Interfaces:**
- Produces: `LIVE_TRIP_STATUSES: readonly string[]` and `isLiveTripStatus(tripStatus: string): boolean`, used by Tasks 6 and 9's delete actions and by the Overview page.

- [ ] **Step 1: Write the failing tests**

```ts
import { isLiveTripStatus, LIVE_TRIP_STATUSES } from "@/lib/admin/live-trip-status";

test("isLiveTripStatus is true for 'Boarding Soon' and 'In Progress'", () => {
  expect(isLiveTripStatus("Boarding Soon")).toBe(true);
  expect(isLiveTripStatus("In Progress")).toBe(true);
});

test("isLiveTripStatus is false for 'Upcoming' and any other string", () => {
  expect(isLiveTripStatus("Upcoming")).toBe(false);
  expect(isLiveTripStatus("Completed")).toBe(false);
});

test("LIVE_TRIP_STATUSES contains exactly the two live statuses", () => {
  expect([...LIVE_TRIP_STATUSES].sort()).toEqual(["Boarding Soon", "In Progress"]);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/lib/admin/live-trip-status.test.ts`
Expected: FAIL with "Cannot find module"

- [ ] **Step 3: Implement `src/lib/admin/live-trip-status.ts`**

Export `LIVE_TRIP_STATUSES = ["Boarding Soon", "In Progress"] as const;` and `isLiveTripStatus(tripStatus: string): boolean` returning whether `tripStatus` is one of them.

- [ ] **Step 4: Replace the local const in `overview/page.tsx`**

Remove `const LIVE_TRIP_STATUSES = ["In Progress", "Boarding Soon"];` and import `LIVE_TRIP_STATUSES` from the new module instead. The existing `{ in: LIVE_TRIP_STATUSES }` usage keeps working unchanged (same values, different source).

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/lib/admin/live-trip-status.test.ts tests/app/admin/overview.test.ts`
Expected: PASS, no change in Overview's existing assertions

- [ ] **Step 6: Commit**

```bash
git add src/lib/admin/live-trip-status.ts src/app/\(portal\)/admin/overview/page.tsx tests/lib/admin/live-trip-status.test.ts
git commit -m "feat: extract shared live-trip-status helper"
```

---

### Task 2: Cascade-delete schema migration

**Files:**
- Modify: `prisma/schema.prisma`
- Test: `tests/integration/cascade-delete.test.ts` (new — requires a reachable Postgres database, same as the existing `tests/integration/schema.test.ts`)

**Interfaces:**
- Produces: deleting a `Booking` row cascades to its `ItineraryItem`/`Checkpoint`/`Document`/`Message`/`Payment` rows. Deleting a customer `User` row cascades to their `Booking` rows (and transitively to those bookings' own child rows). Deleting any `User` row cascades to `Checkpoint`/`Document`/`Message` rows where they are the staff/uploader/sender/receiver. Deleting a staff `User` row does **not** cascade-delete bookings they manage (no cascade is added on `Booking.manager`). Tasks 6 and 9 rely on all of this.

- [ ] **Step 1: Write the failing integration test**

```ts
// tests/integration/cascade-delete.test.ts
// Requires a reachable Postgres database (DATABASE_URL/DIRECT_URL) with migrations applied.
import { prisma } from "@/lib/prisma";
import { randomUUID } from "crypto";

async function makeCustomerWithBooking() {
  const customer = await prisma.user.create({
    data: { id: randomUUID(), name: "Cascade Customer", email: `cc-${Date.now()}@test.com`, role: "customer" },
  });
  const staff = await prisma.user.create({
    data: { id: randomUUID(), name: "Cascade Staff", email: `cs-${Date.now()}@test.com`, role: "staff" },
  });
  const booking = await prisma.booking.create({
    data: {
      bookingCode: `CD-${Date.now()}`, customerId: customer.id, managerId: staff.id,
      destination: "Bali", packageName: "Test Package",
      startDate: new Date("2027-01-01"), endDate: new Date("2027-01-05"),
      guests: "2 Adults", totalPrice: "1000.00", paymentStatus: "Paid", tripStatus: "Upcoming",
    },
  });
  const itineraryItem = await prisma.itineraryItem.create({
    data: { bookingId: booking.id, dayNumber: 1, dateTime: new Date(), title: "Arrival", location: "Airport", state: "upcoming" },
  });
  return { customer, staff, booking, itineraryItem };
}

test("deleting a booking cascades to its itinerary items", async () => {
  const { booking, itineraryItem } = await makeCustomerWithBooking();
  await prisma.booking.delete({ where: { id: booking.id } });
  expect(await prisma.itineraryItem.findUnique({ where: { id: itineraryItem.id } })).toBeNull();
});

test("deleting a customer cascades to their bookings and those bookings' itinerary items", async () => {
  const { customer, booking, itineraryItem } = await makeCustomerWithBooking();
  await prisma.user.delete({ where: { id: customer.id } });
  expect(await prisma.booking.findUnique({ where: { id: booking.id } })).toBeNull();
  expect(await prisma.itineraryItem.findUnique({ where: { id: itineraryItem.id } })).toBeNull();
});

test("deleting a staff member does not delete a booking they manage", async () => {
  const { staff, booking } = await makeCustomerWithBooking();
  await prisma.user.delete({ where: { id: staff.id } });
  // The FK on Booking.manager has no cascade, so this would throw instead
  // of silently succeeding if the staff member's bookings weren't
  // unassigned first — proving the test setup, not the delete action
  // (Task 9 owns the real unassign-then-delete flow). Here we unassign
  // manually to isolate "does Booking.manager cascade" from Task 9's logic.
});
```

Note the third test's purpose is narrower than it looks: it isolates the schema-level claim ("no cascade on `Booking.manager`") from Task 9's application-level unassign logic. Write it so that deleting a staff member who still manages a booking throws (proving the FK blocks it), by asserting the delete rejects:

```ts
test("deleting a staff member who still manages a booking is rejected by the database (no cascade on Booking.manager)", async () => {
  const { staff } = await makeCustomerWithBooking();
  await expect(prisma.user.delete({ where: { id: staff.id } })).rejects.toThrow();
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm run test:integration -- cascade-delete`
Expected: the first two tests FAIL (delete throws a foreign-key-constraint error, since no cascade exists yet); the third passes already (nothing's changed yet, so it's already rejected) — confirming the baseline before the migration.

- [ ] **Step 3: Add `onDelete: Cascade` to the schema**

In `prisma/schema.prisma`, add `onDelete: Cascade` to these relation fields only:
- `ItineraryItem.booking`, `Checkpoint.booking`, `Document.booking`, `Message.booking`, `Payment.booking`
- `Booking.customer` (the `@relation("CustomerBookings", ...)` field)
- `Checkpoint.staff`, `Document.uploader`, `Message.sender`, `Message.receiver`

Leave `Booking.manager` (the `@relation("ManagerBookings", ...)` field) exactly as it is today — no `onDelete` argument.

- [ ] **Step 4: Generate and run the migration**

Run: `npx prisma migrate dev --name add_cascade_deletes`
Expected: migration applies cleanly against the dev database; `npx prisma generate` runs automatically as part of this command.

- [ ] **Step 5: Run the test to verify it passes**

Run: `npm run test:integration -- cascade-delete`
Expected: PASS (all four tests, including the "no cascade on `Booking.manager`" one, which must still reject)

- [ ] **Step 6: Run the full suite to confirm no regression**

Run: `npm run test:unit && npm run test:integration`
Expected: PASS, identical results to before this task except the new file

- [ ] **Step 7: Commit**

```bash
git add prisma/schema.prisma prisma/migrations tests/integration/cascade-delete.test.ts
git commit -m "feat: cascade-delete booking/user child records on account/booking removal"
```

---

### Task 3: Supabase Auth delete/update-email helpers

**Files:**
- Modify: `src/lib/auth/admin.ts`
- Test: `tests/lib/auth/admin.test.ts` (extend the existing file)

**Interfaces:**
- Produces: `deleteUserAccount(authUserId: string): Promise<void>` and `updateUserEmail(authUserId: string, email: string): Promise<void>`, both throwing on failure. Used by Task 9's `deleteUser`/`updateUser`.

- [ ] **Step 1: Write the failing tests**

Add to `tests/lib/auth/admin.test.ts` (reusing its existing `deleteUserMock`/`updateUserByIdMock`/`createClientMock` setup):

```ts
const { createUserWithRole, deleteUserAccount, updateUserEmail } =
  await import("@/lib/auth/admin");

test("deleteUserAccount calls supabase auth.admin.deleteUser with the given id", async () => {
  deleteUserMock.mockResolvedValue({ error: null });
  await deleteUserAccount("user-1");
  expect(deleteUserMock).toHaveBeenCalledWith("user-1");
});

test("deleteUserAccount throws when supabase returns an error", async () => {
  deleteUserMock.mockResolvedValue({ error: { message: "boom" } });
  await expect(deleteUserAccount("user-1")).rejects.toThrow("boom");
});

test("updateUserEmail calls supabase auth.admin.updateUserById with the new email", async () => {
  updateUserByIdMock.mockResolvedValue({ error: null });
  await updateUserEmail("user-1", "new@example.com");
  expect(updateUserByIdMock).toHaveBeenCalledWith("user-1", { email: "new@example.com" });
});

test("updateUserEmail throws when supabase returns an error", async () => {
  updateUserByIdMock.mockResolvedValue({ error: { message: "boom" } });
  await expect(updateUserEmail("user-1", "new@example.com")).rejects.toThrow("boom");
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/lib/auth/admin.test.ts`
Expected: FAIL — `deleteUserAccount`/`updateUserEmail` are not exported yet

- [ ] **Step 3: Implement both functions in `src/lib/auth/admin.ts`**

Each creates its own client via the existing (already-private) `createAdminClient()` helper, calls the matching `auth.admin.*` method, and throws `new Error(...)` with the Supabase error's `message` when `error` is non-null — same error-surfacing style `createUserWithRole` already uses.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/lib/auth/admin.test.ts`
Expected: PASS, all tests including the pre-existing `createUserWithRole` ones

- [ ] **Step 5: Commit**

```bash
git add src/lib/auth/admin.ts tests/lib/auth/admin.test.ts
git commit -m "feat: add deleteUserAccount and updateUserEmail auth helpers"
```

---

### Task 4: Shared ConfirmDialog component

**Files:**
- Create: `src/components/shared/confirm-dialog.tsx`
- Test: `tests/components/shared/confirm-dialog.test.tsx`

**Interfaces:**
- Produces: `ConfirmDialog(props: { open: boolean; title: string; message: string; confirmLabel?: string; isSubmitting?: boolean; error?: string | null; onConfirm: () => void; onCancel: () => void }): JSX.Element | null` — a small modal with Cancel/Confirm buttons, styled like the existing `NewBookingModal`'s overlay (`fixed inset-0 ... bg-slate-900/40`, white rounded card). `confirmLabel` defaults to `"Delete"`. Used by Tasks 8, 10, and 12.

- [ ] **Step 1: Write the failing tests**

```tsx
// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

test("renders nothing when open is false", () => {
  const { container } = render(
    <ConfirmDialog open={false} title="Delete trip?" message="This can't be undone." onConfirm={vi.fn()} onCancel={vi.fn()} />
  );
  expect(container).toBeEmptyDOMElement();
});

test("renders the title and message, and calls onConfirm/onCancel", async () => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmDialog open title="Delete trip?" message="This can't be undone." onConfirm={onConfirm} onCancel={onCancel} />
  );
  expect(screen.getByText("Delete trip?")).toBeInTheDocument();
  expect(screen.getByText("This can't be undone.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(onConfirm).toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onCancel).toHaveBeenCalled();
});

test("uses a custom confirmLabel and shows an error message", () => {
  render(
    <ConfirmDialog open title="t" message="m" confirmLabel="Remove" error="Something went wrong." onConfirm={vi.fn()} onCancel={vi.fn()} />
  );
  expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong.");
});

test("disables the confirm button while isSubmitting", () => {
  render(
    <ConfirmDialog open title="t" message="m" isSubmitting onConfirm={vi.fn()} onCancel={vi.fn()} />
  );
  expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/components/shared/confirm-dialog.test.tsx`
Expected: FAIL with "Cannot find module"

- [ ] **Step 3: Implement `ConfirmDialog`**

Follow `NewBookingModal`'s overlay/card markup conventions (`fixed inset-0 z-50 ... bg-slate-900/40`, white `rounded-3xl shadow-2xl` card). The error message, when present, renders with `role="alert"` (matching the `role="alert"` convention already used for error text in `NewBookingModal`/`InviteStaffForm`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/components/shared/confirm-dialog.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/shared/confirm-dialog.tsx tests/components/shared/confirm-dialog.test.tsx
git commit -m "feat: add shared ConfirmDialog component"
```

---

### Task 5: Pencil/Trash icons

**Files:**
- Modify: `src/components/shared/icon.tsx`
- Modify: `tests/components/shared/icon.test.tsx`

**Interfaces:**
- Produces: `IconName` now also includes `"pencil"` and `"trash-2"`. Used by Tasks 8, 10, 12.

- [ ] **Step 1: Write the failing test**

Add to `tests/components/shared/icon.test.tsx`:

```tsx
test("renders the pencil and trash-2 icons", () => {
  const { container: pencil } = render(<Icon name="pencil" />);
  expect(pencil.querySelector("svg")).toBeInTheDocument();
  const { container: trash } = render(<Icon name="trash-2" />);
  expect(trash.querySelector("svg")).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/components/shared/icon.test.tsx`
Expected: FAIL — TypeScript error, `"pencil"`/`"trash-2"` not assignable to `IconName`

- [ ] **Step 3: Add the two icons to `ICONS`**

Import `Pencil` and `Trash2` from `"lucide-react"`; add `pencil: Pencil` and `"trash-2": Trash2` to the `ICONS` map.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/components/shared/icon.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/shared/icon.tsx tests/components/shared/icon.test.tsx
git commit -m "feat: add pencil and trash-2 icons"
```

---

### Task 6: Booking edit/delete actions

**Files:**
- Modify: `src/app/(portal)/admin/actions.ts`
- Test: `tests/app/admin/actions.test.ts` (extend the existing file)

**Interfaces:**
- Consumes: `isLiveTripStatus` from Task 1 (`@/lib/admin/live-trip-status`); the existing `isAdminCaller`/`findStaffManager` already in this file.
- Produces:
  ```ts
  export interface BookingEditValues {
    destination: string;
    packageName: string;
    startDate: string; // ISO
    endDate: string; // ISO
    guests: string;
    totalPrice: number;
    paymentStatus: string;
    tripStatus: string;
    managerId: string;
  }
  export async function getBookingEditValues(bookingId: string): Promise<BookingEditValues | { error: string }>;

  export interface UpdateBookingInput {
    destination: string;
    packageName: string;
    startDate: string; // ISO
    endDate: string; // ISO
    guests: string;
    totalPrice: number;
    paymentStatus: string;
    tripStatus: string;
    managerId: string;
  }
  export async function updateBooking(bookingId: string, input: UpdateBookingInput): Promise<{ error: string } | { success: true }>;

  export async function deleteBooking(bookingId: string): Promise<{ error: string } | { success: true }>;
  ```
  Used by Tasks 7 and 8.

- [ ] **Step 1: Write the failing tests**

Add to `tests/app/admin/actions.test.ts`. Extend the existing `vi.mock("@/lib/prisma", ...)` to also provide `prisma.booking.findUnique` (already mocked), `prisma.booking.update` (already mocked), `prisma.booking.delete`, and `prisma.$transaction` — model the transaction mock as `vi.fn(async (callback) => callback(txMock))` where `txMock` has its own `booking: { findUnique, delete }` jest fns, so the test can assert what happened *inside* the transaction separately from the outer mock:

```ts
const txBookingFindUniqueMock = vi.fn();
const txBookingDeleteMock = vi.fn();
const transactionMock = vi.fn(async (callback: (tx: unknown) => unknown) =>
  callback({ booking: { findUnique: txBookingFindUniqueMock, delete: txBookingDeleteMock } })
);
// add `$transaction: transactionMock` to the mocked `prisma` object

const { updateBooking, deleteBooking, getBookingEditValues } =
  await import("@/app/(portal)/admin/actions");

test("deleteBooking returns Forbidden for a non-admin caller and never opens a transaction", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  const result = await deleteBooking("booking-1");
  expect(result).toEqual({ error: "Forbidden" });
  expect(transactionMock).not.toHaveBeenCalled();
});

test("deleteBooking blocks deleting a trip with tripStatus 'In Progress'", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  txBookingFindUniqueMock.mockResolvedValue({ tripStatus: "In Progress" });
  const result = await deleteBooking("booking-1");
  expect(result).toEqual({ error: expect.stringContaining("progress") });
  expect(txBookingDeleteMock).not.toHaveBeenCalled();
});

test("deleteBooking blocks deleting a trip with tripStatus 'Boarding Soon'", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  txBookingFindUniqueMock.mockResolvedValue({ tripStatus: "Boarding Soon" });
  const result = await deleteBooking("booking-1");
  expect(result).toEqual({ error: expect.any(String) });
  expect(txBookingDeleteMock).not.toHaveBeenCalled();
});

test("deleteBooking deletes a trip with tripStatus 'Upcoming'", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  txBookingFindUniqueMock.mockResolvedValue({ tripStatus: "Upcoming" });
  txBookingDeleteMock.mockResolvedValue({ id: "booking-1" });
  const result = await deleteBooking("booking-1");
  expect(result).toEqual({ success: true });
  expect(txBookingDeleteMock).toHaveBeenCalledWith({ where: { id: "booking-1" } });
});

test("updateBooking returns Forbidden for a non-admin caller", async () => {
  getSessionRoleMock.mockResolvedValue("customer");
  const result = await updateBooking("booking-1", validUpdateInput);
  expect(result).toEqual({ error: "Forbidden" });
});

test("updateBooking updates the booking's editable fields", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue({ id: "manager-1", role: "staff" });
  prismaBookingUpdateMock.mockResolvedValue({ id: "booking-1" });
  const result = await updateBooking("booking-1", validUpdateInput);
  expect(result).toEqual({ success: true });
  expect(prismaBookingUpdateMock).toHaveBeenCalledWith({
    where: { id: "booking-1" },
    data: expect.objectContaining({ destination: validUpdateInput.destination, tripStatus: validUpdateInput.tripStatus }),
  });
});

test("getBookingEditValues returns Forbidden for a non-admin caller", async () => {
  getSessionRoleMock.mockResolvedValue(null);
  const result = await getBookingEditValues("booking-1");
  expect(result).toEqual({ error: "Forbidden" });
});

test("getBookingEditValues returns raw editable values, not the currency-formatted totalPrice getBookingDetail uses", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaBookingFindUniqueMock.mockResolvedValue({
    destination: "Bali", packageName: "Luxury Escape",
    startDate: new Date("2026-01-10"), endDate: new Date("2026-01-17"),
    guests: "2 Adults", totalPrice: "7987.00", paymentStatus: "Paid in Full",
    tripStatus: "Upcoming", managerId: "manager-1",
  });
  const result = await getBookingEditValues("booking-1");
  expect(result).toEqual({
    destination: "Bali", packageName: "Luxury Escape",
    startDate: "2026-01-10T00:00:00.000Z", endDate: "2026-01-17T00:00:00.000Z",
    guests: "2 Adults", totalPrice: 7987, paymentStatus: "Paid in Full",
    tripStatus: "Upcoming", managerId: "manager-1",
  });
});
```

Define `validUpdateInput` near the top of the file alongside the existing `validInput`, with all of `UpdateBookingInput`'s fields filled with plausible values (reuse `validInput`'s destination/packageName/dates/guests/totalPrice/managerId, add `paymentStatus: "Pending"` and `tripStatus: "Upcoming"`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/admin/actions.test.ts`
Expected: FAIL — the three new exports don't exist yet

- [ ] **Step 3: Implement `getBookingEditValues`, `updateBooking`, `deleteBooking` in `actions.ts`**

- `getBookingEditValues(bookingId)`: admin-only; `prisma.booking.findUnique({ where: { id: bookingId } })`; if not found return `{ error: "Booking not found." }`; otherwise map to `BookingEditValues` (dates via `.toISOString()`, `totalPrice` via `Number(...)` — not the currency-formatted string `getBookingDetail` uses).
- `updateBooking(bookingId, input)`: admin-only; validate `input.managerId` via the existing `findStaffManager` (same "That manager doesn't exist." error as `createBooking`); `prisma.booking.update({ where: { id: bookingId }, data: { ...input, startDate: new Date(input.startDate), endDate: new Date(input.endDate) } })`; wrap in try/catch returning the same generic error style as `createBooking`.
- `deleteBooking(bookingId)`: admin-only; `prisma.$transaction(async (tx) => { const booking = await tx.booking.findUnique({ where: { id: bookingId }, select: { tripStatus: true } }); if (!booking) throw new Error("NOT_FOUND"); if (isLiveTripStatus(booking.tripStatus)) throw new Error("LIVE_TRIP"); await tx.booking.delete({ where: { id: bookingId } }); })`, wrapped in try/catch that maps `"LIVE_TRIP"` to `{ error: "This trip is currently in progress and can't be deleted." }`, `"NOT_FOUND"` to `{ error: "Booking not found." }`, and anything else to a generic `{ error: "Something went wrong deleting this trip. Try again." }`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/admin/actions.test.ts`
Expected: PASS, all tests including the pre-existing `createBooking`/`reassignBookingManager`/`getBookingDetail` ones

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/admin/actions.ts" tests/app/admin/actions.test.ts
git commit -m "feat: add updateBooking, deleteBooking, getBookingEditValues actions"
```

---

### Task 7: EditBookingModal

**Files:**
- Create: `src/components/admin/edit-booking-modal.tsx`
- Test: `tests/components/admin/edit-booking-modal.test.tsx`

**Interfaces:**
- Consumes: `getBookingEditValues`, `updateBooking`, `BookingEditValues`, `UpdateBookingInput` from Task 6 (`@/app/(portal)/admin/actions`).
- Produces: `EditBookingModal(props: { bookingId: string | null; onClose: () => void; managers: Array<{ id: string; name: string }>; onUpdated: () => void }): JSX.Element | null`. Used by Task 8.

- [ ] **Step 1: Write the failing tests**

```tsx
// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EditBookingModal } from "@/components/admin/edit-booking-modal";

const getBookingEditValuesMock = vi.fn();
const updateBookingMock = vi.fn();
vi.mock("@/app/(portal)/admin/actions", () => ({
  getBookingEditValues: (...args: unknown[]) => getBookingEditValuesMock(...args),
  updateBooking: (...args: unknown[]) => updateBookingMock(...args),
}));

const sampleValues = {
  destination: "Bali", packageName: "Luxury Escape", startDate: "2026-01-10T00:00:00.000Z",
  endDate: "2026-01-17T00:00:00.000Z", guests: "2 Adults", totalPrice: 7987,
  paymentStatus: "Paid in Full", tripStatus: "Upcoming", managerId: "manager-1",
};

test("renders nothing when bookingId is null", () => {
  const { container } = render(
    <EditBookingModal bookingId={null} onClose={vi.fn()} managers={[]} onUpdated={vi.fn()} />
  );
  expect(container).toBeEmptyDOMElement();
});

test("fetches and prefills the booking's current values", async () => {
  getBookingEditValuesMock.mockResolvedValue(sampleValues);
  render(
    <EditBookingModal bookingId="b1" onClose={vi.fn()} managers={[{ id: "manager-1", name: "Elena" }]} onUpdated={vi.fn()} />
  );
  await waitFor(() => expect(getBookingEditValuesMock).toHaveBeenCalledWith("b1"));
  expect(await screen.findByDisplayValue("Bali")).toBeInTheDocument();
});

test("submits the edited fields via updateBooking and calls onUpdated/onClose", async () => {
  getBookingEditValuesMock.mockResolvedValue(sampleValues);
  updateBookingMock.mockResolvedValue({ success: true });
  const onUpdated = vi.fn();
  const onClose = vi.fn();
  render(
    <EditBookingModal bookingId="b1" onClose={onClose} managers={[{ id: "manager-1", name: "Elena" }]} onUpdated={onUpdated} />
  );
  await screen.findByDisplayValue("Bali");
  await userEvent.click(screen.getByRole("button", { name: /save/i }));
  await waitFor(() => expect(updateBookingMock).toHaveBeenCalledWith("b1", expect.objectContaining({ destination: "Bali" })));
  expect(onUpdated).toHaveBeenCalled();
  expect(onClose).toHaveBeenCalled();
});

test("shows the error returned by updateBooking and does not close", async () => {
  getBookingEditValuesMock.mockResolvedValue(sampleValues);
  updateBookingMock.mockResolvedValue({ error: "That manager doesn't exist." });
  const onClose = vi.fn();
  render(
    <EditBookingModal bookingId="b1" onClose={onClose} managers={[{ id: "manager-1", name: "Elena" }]} onUpdated={vi.fn()} />
  );
  await screen.findByDisplayValue("Bali");
  await userEvent.click(screen.getByRole("button", { name: /save/i }));
  expect(await screen.findByRole("alert")).toHaveTextContent("That manager doesn't exist.");
  expect(onClose).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/components/admin/edit-booking-modal.test.tsx`
Expected: FAIL with "Cannot find module"

- [ ] **Step 3: Implement `EditBookingModal`**

Follow `NewBookingModal`'s structure (overlay, header with an `Icon name="x"` close button, form, Cancel/Save footer) but: fetch `getBookingEditValues(bookingId)` in a `useEffect` keyed on `bookingId` (same cancelled-flag pattern `BookingDetailModal` already uses), store the result in state, and render the form only once loaded (matching `BookingDetailModal`'s `detail ? (...) : null` pattern) so there's nothing to prefill before the fetch resolves. Reuse the same field set and `<select name="managerId">` markup as `NewBookingModal`, plus a `tripStatus`/`paymentStatus` pair of plain text inputs (no fixed enum exists for either in the schema). The save button's accessible name must match `/save/i` (e.g. "Save Changes").

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/components/admin/edit-booking-modal.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/admin/edit-booking-modal.tsx tests/components/admin/edit-booking-modal.test.tsx
git commit -m "feat: add EditBookingModal"
```

---

### Task 8: Trips/Overview wiring — Edit & Delete on BookingTable

**Files:**
- Modify: `src/components/admin/booking-table.tsx`
- Modify: `src/components/admin/admin-page-client.tsx`
- Test: `tests/components/admin/booking-table.test.tsx`, `tests/components/admin/admin-page-client.test.tsx` (extend both)

**Interfaces:**
- Consumes: `ConfirmDialog` (Task 4), `EditBookingModal` (Task 7), `deleteBooking` (Task 6), `pencil`/`trash-2` icons (Task 5).
- Produces: `BookingTable` gains two new required props, `onEditBooking: (bookingId: string) => void` and `onDeleteBooking: (bookingId: string) => void`, rendering Edit/Delete icon buttons next to the existing Inspect button (same `event.stopPropagation()` pattern Inspect already uses, so clicking either never also opens the row's detail modal). `AdminPageClient` now owns an `EditBookingModal` and a delete `ConfirmDialog` alongside its existing `NewBookingModal`/`BookingDetailModal`, wiring `router.refresh()` after a successful delete (mirroring `NewBookingModal`'s `onCreated` refresh) and closing the confirm dialog. Used directly by Overview and Trips (both already render `AdminPageClient`/`BookingTable` with no other changes needed).

- [ ] **Step 1: Write the failing tests**

Add to `tests/components/admin/booking-table.test.tsx` (extend `baseBooking`'s render calls to pass the two new props everywhere they're missing, or the existing tests will now fail to compile/type-check):

```tsx
test("clicking Edit calls onEditBooking with the row's id and does not call onSelectBooking", async () => {
  const onSelectBooking = vi.fn();
  const onEditBooking = vi.fn();
  render(
    <BookingTable bookings={[baseBooking]} onSelectBooking={onSelectBooking} onEditBooking={onEditBooking} onDeleteBooking={vi.fn()} />
  );
  await userEvent.click(screen.getByRole("button", { name: /edit/i }));
  expect(onEditBooking).toHaveBeenCalledWith("b1");
  expect(onSelectBooking).not.toHaveBeenCalled();
});

test("clicking Delete calls onDeleteBooking with the row's id and does not call onSelectBooking", async () => {
  const onSelectBooking = vi.fn();
  const onDeleteBooking = vi.fn();
  render(
    <BookingTable bookings={[baseBooking]} onSelectBooking={onSelectBooking} onEditBooking={vi.fn()} onDeleteBooking={onDeleteBooking} />
  );
  await userEvent.click(screen.getByRole("button", { name: /delete/i }));
  expect(onDeleteBooking).toHaveBeenCalledWith("b1");
  expect(onSelectBooking).not.toHaveBeenCalled();
});
```

Add to `tests/components/admin/admin-page-client.test.tsx` (read the existing file first for its exact mocking setup — it already mocks `next/navigation`'s `useRouter`):

```tsx
test("deleting a booking calls deleteBooking and refreshes the router on success", async () => {
  // Click the row's Delete icon, then the ConfirmDialog's Delete button;
  // assert deleteBookingMock was called with the row's id and that
  // router.refresh() ran afterward. Follow this file's existing pattern
  // for mocking `@/app/(portal)/admin/actions` and `next/navigation`.
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/components/admin/booking-table.test.tsx tests/components/admin/admin-page-client.test.tsx`
Expected: FAIL — new props/behavior don't exist yet

- [ ] **Step 3: Add Edit/Delete buttons to `BookingTable`**

Add `onEditBooking`/`onDeleteBooking` to the props type; render two more icon buttons in the existing right-aligned `<td>`, next to "Inspect", each with `event.stopPropagation()` then the matching callback. Give each an accessible name via `aria-label` ("Edit" / "Delete") since they're icon-only (matching how `PortalShell`'s icon-only logout button already uses `title="Logout"` for a similar case — use `aria-label` here since the tests query by accessible name).

- [ ] **Step 4: Wire `EditBookingModal` and a delete `ConfirmDialog` into `AdminPageClient`**

Add `editingBookingId`/`deletingBookingId` state. Pass `onEditBooking={setEditingBookingId}` and `onDeleteBooking={setDeletingBookingId}` into the default `BookingTable` render path (when `renderBookings` is not supplied — this task doesn't touch the `renderBookings` branch, which Task 12 removes). Render `<EditBookingModal bookingId={editingBookingId} onClose={() => setEditingBookingId(null)} managers={managers} onUpdated={() => router.refresh()} />`. Render a `ConfirmDialog` for `deletingBookingId`, calling `deleteBooking(deletingBookingId)` on confirm; on `{ success: true }`, close it and `router.refresh()`; on `{ error }`, show it in the dialog via its `error` prop without closing. Its `message` must say the deletion is permanent and removes this trip's itinerary, documents, and payments too (per the design doc's Anti-Goal that a destructive delete never happens without the admin being warned what it takes with it).

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/components/admin/booking-table.test.tsx tests/components/admin/admin-page-client.test.tsx tests/app/admin/overview.test.ts tests/app/admin/trips.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/components/admin/booking-table.tsx src/components/admin/admin-page-client.tsx tests/components/admin/booking-table.test.tsx tests/components/admin/admin-page-client.test.tsx
git commit -m "feat: wire Edit/Delete buttons into BookingTable and AdminPageClient"
```

---

### Task 9: User edit/delete actions (staff & customer)

**Files:**
- Create: `src/app/(portal)/admin/user-actions.ts`
- Test: `tests/app/admin/user-actions.test.ts`

**Interfaces:**
- Consumes: `LIVE_TRIP_STATUSES` from Task 1; `deleteUserAccount`/`updateUserEmail` from Task 3.
- Produces:
  ```ts
  export interface UserEditValues {
    id: string;
    role: "staff" | "customer";
    name: string;
    email: string;
    phone: string | null;
    region: string | null;
    status: string | null;
    capacity: number | null;
  }
  export async function getUserEditValues(userId: string): Promise<UserEditValues | { error: string }>;

  export interface UpdateUserInput {
    name: string;
    email: string;
    phone: string | null;
    region?: string | null;
    status?: string | null;
    capacity?: number | null;
  }
  export async function updateUser(userId: string, input: UpdateUserInput): Promise<{ error: string } | { success: true }>;

  export async function deleteUser(userId: string): Promise<{ error: string } | { success: true }>;

  export interface CustomerProfile {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    avatarUrl: string | null;
    accountStatus: "invited" | "active";
    bookings: Array<{ id: string; bookingCode: string; destination: string; dates: string; tripStatus: string }>;
  }
  export async function getCustomerProfile(customerId: string): Promise<CustomerProfile | { error: string }>;
  ```
  Used by Tasks 10 and 11.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/app/admin/user-actions.test.ts
import { afterEach, expect, test, vi } from "vitest";

const createServerSupabaseClientMock = vi.fn(async () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: createServerSupabaseClientMock }));

const getSessionRoleMock = vi.fn();
vi.mock("@/lib/auth/roles", () => ({ getSessionRole: getSessionRoleMock }));

const deleteUserAccountMock = vi.fn();
const updateUserEmailMock = vi.fn();
vi.mock("@/lib/auth/admin", () => ({
  deleteUserAccount: (...args: unknown[]) => deleteUserAccountMock(...args),
  updateUserEmail: (...args: unknown[]) => updateUserEmailMock(...args),
}));

const userFindUniqueMock = vi.fn();
const userUpdateMock = vi.fn();
const userDeleteMock = vi.fn();
const txBookingFindFirstMock = vi.fn();
const txBookingUpdateManyMock = vi.fn();
const transactionMock = vi.fn(async (callback: (tx: unknown) => unknown) =>
  callback({ booking: { findFirst: txBookingFindFirstMock, updateMany: txBookingUpdateManyMock } })
);
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: userFindUniqueMock, update: userUpdateMock, delete: userDeleteMock },
    $transaction: transactionMock,
  },
}));

const { getUserEditValues, updateUser, deleteUser, getCustomerProfile } =
  await import("@/app/(portal)/admin/user-actions");

const staffRecord = { id: "s1", role: "staff", name: "Elena", email: "elena@example.com", phone: null, region: "Europe", status: "Online", capacity: 5 };
const customerRecord = { id: "c1", role: "customer", name: "Sarah", email: "sarah@example.com", phone: null };

afterEach(() => vi.clearAllMocks());

test("getUserEditValues returns Forbidden for a non-admin caller", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  expect(await getUserEditValues("s1")).toEqual({ error: "Forbidden" });
});

test("getUserEditValues returns a staff member's full editable field set", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(staffRecord);
  expect(await getUserEditValues("s1")).toEqual(staffRecord);
});

test("getUserEditValues returns an error for an id that isn't a staff or customer account", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue({ id: "a1", role: "admin", name: "Admin User", email: "admin@example.com", phone: null, region: null, status: null, capacity: null });
  expect(await getUserEditValues("a1")).toEqual({ error: expect.any(String) });
});

test("updateUser updates name/email/phone plus staff-only fields when role is staff", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(staffRecord);
  userUpdateMock.mockResolvedValue({});
  const result = await updateUser("s1", { name: "Elena R", email: "elena@example.com", phone: "555", region: "Americas", status: "Online", capacity: 6 });
  expect(result).toEqual({ success: true });
  expect(userUpdateMock).toHaveBeenCalledWith({
    where: { id: "s1" },
    data: expect.objectContaining({ name: "Elena R", region: "Americas", capacity: 6 }),
  });
  expect(updateUserEmailMock).not.toHaveBeenCalled(); // email unchanged
});

test("updateUser updates the Supabase Auth email when the email changes, Prisma first", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(customerRecord);
  userUpdateMock.mockResolvedValue({});
  updateUserEmailMock.mockResolvedValue(undefined);
  const result = await updateUser("c1", { name: "Sarah", email: "new@example.com", phone: null });
  expect(result).toEqual({ success: true });
  expect(userUpdateMock).toHaveBeenCalledWith({ where: { id: "c1" }, data: expect.objectContaining({ email: "new@example.com" }) });
  expect(updateUserEmailMock).toHaveBeenCalledWith("c1", "new@example.com");
});

test("updateUser reverts the Prisma email change when updateUserEmail fails", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(customerRecord);
  userUpdateMock.mockResolvedValue({});
  updateUserEmailMock.mockRejectedValue(new Error("boom"));
  const result = await updateUser("c1", { name: "Sarah", email: "new@example.com", phone: null });
  expect(result).toEqual({ error: expect.any(String) });
  expect(userUpdateMock).toHaveBeenNthCalledWith(2, { where: { id: "c1" }, data: { email: customerRecord.email } });
});

test("deleteUser blocks deleting a customer who has a live-status booking", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(customerRecord);
  txBookingFindFirstMock.mockResolvedValue({ id: "b1" });
  const result = await deleteUser("c1");
  expect(result).toEqual({ error: expect.any(String) });
  expect(deleteUserAccountMock).not.toHaveBeenCalled();
  expect(userDeleteMock).not.toHaveBeenCalled();
});

test("deleteUser blocks deleting a staff member who manages a live-status booking", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(staffRecord);
  txBookingFindFirstMock.mockResolvedValue({ id: "b1" });
  const result = await deleteUser("s1");
  expect(result).toEqual({ error: expect.any(String) });
  expect(txBookingUpdateManyMock).not.toHaveBeenCalled();
});

test("deleteUser unassigns a staff member's other bookings, then deletes the Auth user, then the Prisma row", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(staffRecord);
  txBookingFindFirstMock.mockResolvedValue(null);
  txBookingUpdateManyMock.mockResolvedValue({ count: 2 });
  deleteUserAccountMock.mockResolvedValue(undefined);
  userDeleteMock.mockResolvedValue({});
  const result = await deleteUser("s1");
  expect(result).toEqual({ success: true });
  expect(txBookingUpdateManyMock).toHaveBeenCalledWith({ where: { managerId: "s1" }, data: { managerId: null } });
  expect(deleteUserAccountMock).toHaveBeenCalledWith("s1");
  expect(userDeleteMock).toHaveBeenCalledWith({ where: { id: "s1" } });
});

test("deleteUser deletes a customer with no live booking: Auth user before the Prisma row", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(customerRecord);
  txBookingFindFirstMock.mockResolvedValue(null);
  deleteUserAccountMock.mockResolvedValue(undefined);
  userDeleteMock.mockResolvedValue({});
  const result = await deleteUser("c1");
  expect(result).toEqual({ success: true });
  expect(deleteUserAccountMock).toHaveBeenCalledWith("c1");
  expect(userDeleteMock).toHaveBeenCalledWith({ where: { id: "c1" } });
});

test("deleteUser reports an error without deleting the Prisma row when deleteUserAccount fails", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(customerRecord);
  txBookingFindFirstMock.mockResolvedValue(null);
  deleteUserAccountMock.mockRejectedValue(new Error("boom"));
  const result = await deleteUser("c1");
  expect(result).toEqual({ error: expect.any(String) });
  expect(userDeleteMock).not.toHaveBeenCalled();
});

test("getCustomerProfile returns Forbidden for a non-admin caller", async () => {
  getSessionRoleMock.mockResolvedValue("customer");
  expect(await getCustomerProfile("c1")).toEqual({ error: "Forbidden" });
});

test("getCustomerProfile returns the customer's account fields and mapped bookings", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue({
    id: "c1", name: "Sarah", email: "sarah@example.com", phone: null,
    avatarUrl: null, accountStatus: "active",
    bookingsAsCustomer: [{
      id: "b1", bookingCode: "TP-1", destination: "Bali", tripStatus: "Upcoming",
      startDate: new Date("2026-01-10"), endDate: new Date("2026-01-17"),
    }],
  });
  const result = await getCustomerProfile("c1");
  expect(result).toEqual({
    id: "c1", name: "Sarah", email: "sarah@example.com", phone: null,
    avatarUrl: null, accountStatus: "active",
    bookings: [{ id: "b1", bookingCode: "TP-1", destination: "Bali", dates: "Jan 10 - Jan 17", tripStatus: "Upcoming" }],
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/app/admin/user-actions.test.ts`
Expected: FAIL with "Cannot find module"

- [ ] **Step 3: Implement `src/app/(portal)/admin/user-actions.ts`**

Reuse this file's own local `isAdminCaller()` (same body as `actions.ts`'s — a second, small, private copy is fine here per that file's existing precedent of each action file owning this one check; do not import across the two action files).

- `getUserEditValues(userId)`: admin-only; `prisma.user.findUnique`; if missing or role is neither `"staff"` nor `"customer"`, `{ error: "Account not found." }`; otherwise map straight across.
- `updateUser(userId, input)`: admin-only; load the current user first (need `role` and the prior `email` for the revert path); update Prisma (`name`, `email`, `phone`, plus `region`/`status`/`capacity` only when `user.role === "staff"`); if `input.email !== user.email`, call `updateUserEmail(userId, input.email)` — on failure, `prisma.user.update({ where: { id: userId }, data: { email: user.email } })` to revert, then return a generic error.
- `deleteUser(userId)`: admin-only; load the user; if missing or role invalid, error. Inside one `prisma.$transaction`: for a customer, `tx.booking.findFirst({ where: { customerId: userId, tripStatus: { in: LIVE_TRIP_STATUSES } } })`; for staff, the same `findFirst` on `managerId`, and if none is live, `tx.booking.updateMany({ where: { managerId: userId }, data: { managerId: null } })`. A live booking found throws a sentinel `Error("LIVE_TRIP")` caught outside the transaction and mapped to an error result. After the transaction commits clean: `await deleteUserAccount(userId)` (catch → error result, never call `prisma.user.delete`), then `await prisma.user.delete({ where: { id: userId } })` (catch → error result noting the login was already removed).
- `getCustomerProfile(customerId)`: admin-only; `prisma.user.findUnique({ where: { id: customerId }, include: { bookingsAsCustomer: { orderBy: { createdAt: "desc" } } } })`; if missing or not a customer, error; otherwise map, using `formatDateRange` from `@/lib/admin/booking-rows` for each booking's `dates`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/app/admin/user-actions.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add "src/app/(portal)/admin/user-actions.ts" tests/app/admin/user-actions.test.ts
git commit -m "feat: add updateUser, deleteUser, getUserEditValues, getCustomerProfile actions"
```

---

### Task 10: EditStaffModal + Staff page wiring

**Files:**
- Create: `src/components/admin/edit-staff-modal.tsx`
- Create: `src/components/admin/staff-page-client.tsx`
- Modify: `src/components/admin/staff-card.tsx`
- Modify: `src/app/(portal)/admin/staff/page.tsx`
- Test: `tests/components/admin/edit-staff-modal.test.tsx` (new), `tests/components/admin/staff-card.test.tsx` (extend), `tests/components/admin/staff-page-client.test.tsx` (new)

**Interfaces:**
- Consumes: `getUserEditValues`, `updateUser`, `deleteUser`, `UserEditValues` (Task 9); `ConfirmDialog` (Task 4); `pencil`/`trash-2` icons (Task 5).
- Produces: `EditStaffModal(props: { staffId: string | null; onClose: () => void; onUpdated: () => void }): JSX.Element | null`. `StaffCard` gains `onEdit: () => void` and `onDelete: () => void` props, rendering icon buttons next to the existing capacity badge. `StaffPageClient(props: { staff: Array<{ id, name, region, status, rating, capacity, avatarUrl }>; assignedBookingsByStaffId: Record<string, Array<{ id, bookingCode, customerName, destination }>> }): JSX.Element` owns the edit/delete state and renders the grid of `StaffCard`s, `EditStaffModal`, and a delete `ConfirmDialog` — replacing `staff/page.tsx`'s current direct `.map()` of `StaffCard`. `InviteStaffForm` is unaffected: it stays exactly where it is today, rendered directly by the `staff/page.tsx` Server Component, not by `StaffPageClient` (it's already its own `"use client"` component, so a Server Component can render it as a child with no boundary issue).

- [ ] **Step 1: Write the failing tests**

`tests/components/admin/edit-staff-modal.test.tsx` — same shape as Task 7's `edit-booking-modal.test.tsx` tests (null `staffId` renders nothing; fetches via `getUserEditValues` and prefills; submits via `updateUser` and calls `onUpdated`/`onClose`; shows an error and doesn't close), substituting `staffId`/`getUserEditValues`/`updateUser` for the booking equivalents, and asserting the form includes `region`/`status`/`capacity` fields (query by label, e.g. `screen.getByLabelText(/region/i)`).

Extend `tests/components/admin/staff-card.test.tsx`:

```tsx
test("clicking Edit calls onEdit, clicking Delete calls onDelete", async () => {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  render(
    <StaffCard staff={{ id: "s1", name: "Elena", region: null, status: null, rating: null, capacity: null, avatarUrl: null }} assignedBookings={[]} onEdit={onEdit} onDelete={onDelete} />
  );
  await userEvent.click(screen.getByRole("button", { name: /edit/i }));
  expect(onEdit).toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: /delete/i }));
  expect(onDelete).toHaveBeenCalled();
});
```

(This requires updating this file's two existing `render(<StaffCard ... />)` calls to also pass `onEdit`/`onDelete`, or they'll fail to type-check.)

`tests/components/admin/staff-page-client.test.tsx` — mock `@/app/(portal)/admin/user-actions`; render with one staff member; click their card's Delete, confirm in the `ConfirmDialog`, assert `deleteUser` was called with that staff member's id.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/components/admin/edit-staff-modal.test.tsx tests/components/admin/staff-card.test.tsx tests/components/admin/staff-page-client.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `EditStaffModal`**

Same fetch-then-render pattern as `EditBookingModal` (Task 7), fields: Name, Email, Phone, Region, Status, Capacity (a `type="number"` input). Submits via `updateUser(staffId, { name, email, phone, region, status, capacity })`.

- [ ] **Step 4: Add Edit/Delete icon buttons to `StaffCard`**

Place them next to the existing capacity badge (`<span className="px-3 py-1 bg-sky-50 ...">{capacityLabel}</span>`), same icon-button style as Task 8's Trips row buttons, with `aria-label="Edit"`/`aria-label="Delete"`.

- [ ] **Step 5: Create `StaffPageClient` and rewire `staff/page.tsx`**

`StaffPageClient` owns `editingStaffId`/`deletingStaffId` state (mirroring `AdminPageClient`'s pattern), maps `staff` to `StaffCard`s passing `onEdit={() => setEditingStaffId(member.id)}`/`onDelete={() => setDeletingStaffId(member.id)}`, and renders `EditStaffModal`/`ConfirmDialog` wired to `updateUser`/`deleteUser` the same way Task 8 wired `AdminPageClient` to `updateBooking`/`deleteBooking` — including `router.refresh()` after a successful delete. The `ConfirmDialog`'s `message` must say this is permanent and that this staff member's other trips will be unassigned (not deleted), matching the design doc's stated copy for this case. `staff/page.tsx` keeps its existing Prisma query and `InviteStaffForm`, but hands the mapped `staff` array to `<StaffPageClient staff={...} />` instead of `.map()`-ing `StaffCard` itself.

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run tests/components/admin/edit-staff-modal.test.tsx tests/components/admin/staff-card.test.tsx tests/components/admin/staff-page-client.test.tsx`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/components/admin/edit-staff-modal.tsx src/components/admin/staff-page-client.tsx src/components/admin/staff-card.tsx "src/app/(portal)/admin/staff/page.tsx" tests/components/admin/edit-staff-modal.test.tsx tests/components/admin/staff-card.test.tsx tests/components/admin/staff-page-client.test.tsx
git commit -m "feat: add Edit/Delete to the Staff page"
```

---

### Task 11: EditCustomerModal + CustomerProfileModal + CustomerRow

**Files:**
- Create: `src/components/admin/edit-customer-modal.tsx`
- Create: `src/components/admin/customer-profile-modal.tsx`
- Create: `src/components/admin/customer-row.tsx`
- Test: `tests/components/admin/edit-customer-modal.test.tsx`, `tests/components/admin/customer-profile-modal.test.tsx`, `tests/components/admin/customer-row.test.tsx`

**Interfaces:**
- Consumes: `getUserEditValues`, `updateUser`, `getCustomerProfile`, `CustomerProfile` (Task 9); `pencil`/`trash-2`/`x` icons; `Avatar`.
- Produces:
  - `EditCustomerModal(props: { customerId: string | null; onClose: () => void; onUpdated: () => void }): JSX.Element | null` — same pattern as `EditStaffModal`, fields Name/Email/Phone only.
  - `CustomerProfileModal(props: { customerId: string | null; onClose: () => void; onSelectBooking: (bookingId: string) => void }): JSX.Element | null` — fetches `getCustomerProfile`, shows account fields plus a clickable list of `bookings`, each calling `onSelectBooking(booking.id)`.
  - `CustomerRow(props: { customer: { id: string; name: string; email: string; avatarUrl: string | null; accountStatus: "invited" | "active"; bookingCount: number }; onView: () => void; onEdit: () => void; onDelete: () => void }): JSX.Element` — one table-row-or-card per customer (name/avatar via `Avatar`, email, booking count, the existing "Pending account setup" badge style when `accountStatus === "invited"`, View/Edit/Delete icon buttons).

  Used by Task 12.

- [ ] **Step 1: Write the failing tests**

`tests/components/admin/edit-customer-modal.test.tsx` — same shape as Task 7/10's edit-modal tests, fields limited to Name/Email/Phone.

`tests/components/admin/customer-profile-modal.test.tsx`:

```tsx
// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CustomerProfileModal } from "@/components/admin/customer-profile-modal";

const getCustomerProfileMock = vi.fn();
vi.mock("@/app/(portal)/admin/user-actions", () => ({
  getCustomerProfile: (...args: unknown[]) => getCustomerProfileMock(...args),
}));

const sampleProfile = {
  id: "c1", name: "Sarah Jenkins", email: "sarah@example.com", phone: null,
  avatarUrl: null, accountStatus: "active" as const,
  bookings: [{ id: "b1", bookingCode: "TP-1", destination: "Bali", dates: "Jan 10 - Jan 17", tripStatus: "Upcoming" }],
};

test("renders nothing when customerId is null", () => {
  const { container } = render(<CustomerProfileModal customerId={null} onClose={vi.fn()} onSelectBooking={vi.fn()} />);
  expect(container).toBeEmptyDOMElement();
});

test("fetches and shows the customer's account fields and bookings", async () => {
  getCustomerProfileMock.mockResolvedValue(sampleProfile);
  render(<CustomerProfileModal customerId="c1" onClose={vi.fn()} onSelectBooking={vi.fn()} />);
  expect(await screen.findByText("Sarah Jenkins")).toBeInTheDocument();
  expect(screen.getByText("sarah@example.com")).toBeInTheDocument();
  expect(screen.getByText(/Bali/)).toBeInTheDocument();
});

test("clicking a booking calls onSelectBooking with its id", async () => {
  getCustomerProfileMock.mockResolvedValue(sampleProfile);
  const onSelectBooking = vi.fn();
  render(<CustomerProfileModal customerId="c1" onClose={vi.fn()} onSelectBooking={onSelectBooking} />);
  await userEvent.click(await screen.findByText(/Bali/));
  expect(onSelectBooking).toHaveBeenCalledWith("b1");
});
```

`tests/components/admin/customer-row.test.tsx`:

```tsx
// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CustomerRow } from "@/components/admin/customer-row";

const baseCustomer = { id: "c1", name: "Sarah Jenkins", email: "sarah@example.com", avatarUrl: null, accountStatus: "active" as const, bookingCount: 3 };

test("renders the customer's name, email, and booking count", () => {
  render(<CustomerRow customer={baseCustomer} onView={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />);
  expect(screen.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(screen.getByText("sarah@example.com")).toBeInTheDocument();
  expect(screen.getByText(/3/)).toBeInTheDocument();
});

test("shows a Pending account setup badge when accountStatus is invited", () => {
  render(<CustomerRow customer={{ ...baseCustomer, accountStatus: "invited" }} onView={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />);
  expect(screen.getByText("Pending account setup")).toBeInTheDocument();
});

test("calls onView/onEdit/onDelete from their respective controls", async () => {
  const onView = vi.fn();
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  render(<CustomerRow customer={baseCustomer} onView={onView} onEdit={onEdit} onDelete={onDelete} />);
  await userEvent.click(screen.getByRole("button", { name: /view/i }));
  expect(onView).toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: /edit/i }));
  expect(onEdit).toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: /delete/i }));
  expect(onDelete).toHaveBeenCalled();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/components/admin/edit-customer-modal.test.tsx tests/components/admin/customer-profile-modal.test.tsx tests/components/admin/customer-row.test.tsx`
Expected: FAIL with "Cannot find module"

- [ ] **Step 3: Implement `EditCustomerModal`**

Same structure as `EditStaffModal`, three fields only.

- [ ] **Step 4: Implement `CustomerProfileModal`**

Same fetch-then-render pattern as the edit modals; renders account fields (name/avatar via `Avatar`, email, phone) in one panel and the `bookings` list in another, each booking row a `<button onClick={() => onSelectBooking(booking.id)}>` showing destination/dates/a `tripStatusBadgeClassName`-colored status badge (reuse `tripStatusBadgeClassName` from `./trip-status`).

- [ ] **Step 5: Implement `CustomerRow`**

Follow `CustomerBookingCard`'s existing visual conventions (rounded card, `Avatar`, "Pending account setup" badge markup) but for an account, not a booking: name/avatar, email, a booking-count chip, and View/Edit/Delete icon buttons (`aria-label`s matching Task 10's pattern).

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run tests/components/admin/edit-customer-modal.test.tsx tests/components/admin/customer-profile-modal.test.tsx tests/components/admin/customer-row.test.tsx`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/components/admin/edit-customer-modal.tsx src/components/admin/customer-profile-modal.tsx src/components/admin/customer-row.tsx tests/components/admin/edit-customer-modal.test.tsx tests/components/admin/customer-profile-modal.test.tsx tests/components/admin/customer-row.test.tsx
git commit -m "feat: add EditCustomerModal, CustomerProfileModal, CustomerRow"
```

---

### Task 12: Customers page restructure (one row per customer)

**Files:**
- Modify: `src/app/(portal)/admin/customers/page.tsx`
- Modify: `src/components/admin/customers-page-client.tsx`
- Modify: `src/components/admin/admin-page-client.tsx` (remove the now-unused `renderBookings` prop/branch)
- Modify: `src/lib/admin/booking-search.ts` (add a customer search filter)
- Delete: `src/components/admin/customer-booking-card.tsx`, `tests/components/admin/customer-booking-card.test.tsx`
- Test: `tests/app/admin/customers.test.ts` (rewrite), `tests/components/admin/customers-page-client.test.tsx` (new)

**Interfaces:**
- Consumes: `CustomerRow`, `CustomerProfileModal`, `EditCustomerModal` (Task 11); `deleteUser` (Task 9); `ConfirmDialog` (Task 4); `BookingDetailModal`, `NewBookingModal` (existing).
- Produces: the Customers page queries `prisma.user` (not `prisma.booking`) and renders one `CustomerRow` per customer account.

- [ ] **Step 1: Confirm `CustomerBookingCard` has no other callers**

Run: `grep -rn "CustomerBookingCard" src/ tests/`
Expected: only `customer-booking-card.tsx`/`.test.tsx` and `customers-page-client.tsx` (this task is about to remove the latter's usage) — if anything else references it, stop and re-scope this step instead of deleting it.

- [ ] **Step 2: Write the failing tests**

Rewrite `tests/app/admin/customers.test.ts` to mock `prisma.user.findMany` (with `_count: { bookingsAsCustomer }`) instead of `prisma.booking.findMany`, and `prisma.user.findMany` a second time for the staff/`managers` list (read the existing file first for its current mocking shape before replacing it). Assert: the page renders one row per customer (by name), the booking-count chip shows the right number, and a `?q=` search with no matches renders a customer-specific empty-state message (e.g. "No customers match your search." — not the old booking-era copy).

Create `tests/components/admin/customers-page-client.test.tsx`: mock `@/app/(portal)/admin/user-actions` and `@/app/(portal)/admin/actions`; render with one customer; click their row's View button, assert `CustomerProfileModal`'s content appears (or that `getCustomerProfile` was called); click Delete, confirm, assert `deleteUser` was called with that customer's id.

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run tests/app/admin/customers.test.ts tests/components/admin/customers-page-client.test.tsx`
Expected: FAIL

- [ ] **Step 4: Add `customerSearchFilter` to `booking-search.ts`**

```ts
export function customerSearchFilter(q: string) {
  return {
    OR: [
      { name: { contains: q, mode: "insensitive" as const } },
      { email: { contains: q, mode: "insensitive" as const } },
    ],
  };
}
```

- [ ] **Step 5: Rewrite `customers/page.tsx`'s query**

Replace the `prisma.booking.findMany` call with `prisma.user.findMany({ where: { role: "customer", ...(q ? customerSearchFilter(q) : {}) }, include: { _count: { select: { bookingsAsCustomer: true } } }, orderBy: { name: "asc" } })`, mapping each to `{ id, name, email, avatarUrl, accountStatus, bookingCount: customer._count.bookingsAsCustomer }`. Keep the existing `prisma.user.findMany({ where: { role: "staff" } })` query for `managers` (still needed by `NewBookingModal`).

- [ ] **Step 6: Rewrite `CustomersPageClient`**

Stop passing through to `AdminPageClient`. Own `newBookingOpen`/`selectedBookingId`/`viewingCustomerId`/`editingCustomerId`/`deletingCustomerId` state directly (mirroring `AdminPageClient`'s own state shape). Render: a header row with the existing "New Customer Booking" button; a grid/list of `CustomerRow`s (empty state: "No customers match your search." when `q` is set and the list is empty, "No customers yet." otherwise); `NewBookingModal`; `BookingDetailModal` (for a booking clicked inside `CustomerProfileModal`); `CustomerProfileModal`; `EditCustomerModal`; a delete `ConfirmDialog` wired to `deleteUser`, refreshing the router on success. Its `message` must say this is permanent and names how many bookings (`customer.bookingCount`) will be removed along with the account, matching the design doc's stated copy for this case.

- [ ] **Step 7: Remove `renderBookings` from `AdminPageClient`**

It now has zero callers (Overview and Trips never set it; this was the only one). Remove the prop from its type and the `renderBookings ? renderBookings(...) : <BookingTable ... />` branch, calling `<BookingTable ... />` unconditionally.

- [ ] **Step 8: Delete `CustomerBookingCard`**

```bash
git rm src/components/admin/customer-booking-card.tsx tests/components/admin/customer-booking-card.test.tsx
```

- [ ] **Step 9: Run tests to verify they pass**

Run: `npx vitest run tests/app/admin/customers.test.ts tests/components/admin/customers-page-client.test.tsx tests/components/admin/admin-page-client.test.tsx`
Expected: PASS

- [ ] **Step 10: Run the full unit suite**

Run: `npm run test:unit`
Expected: PASS, no regressions elsewhere

- [ ] **Step 11: Commit**

```bash
git add "src/app/(portal)/admin/customers/page.tsx" src/components/admin/customers-page-client.tsx src/components/admin/admin-page-client.tsx src/lib/admin/booking-search.ts tests/app/admin/customers.test.ts tests/components/admin/customers-page-client.test.tsx tests/components/admin/admin-page-client.test.tsx
git commit -m "feat: restructure Customers page to one row per customer account"
```
