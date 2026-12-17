# Admin CRUD & Delete — Design

## Intent and Why

The admin portal can currently only create bookings (`createBooking`) and
view them (`BookingDetailModal`); staff and customers can only be invited,
never edited or removed. The admin asked for full operational control:
**View, Edit, and Delete** for Trips (bookings), Staff, and Customers. This
gives admins a way to correct mistakes (wrong dates, a typo'd phone number)
and to remove records that no longer belong in the system, without ever
destroying data tied to a trip that is actively happening.

## Goals

- Admin can edit a trip's own fields (destination, package, dates, guests,
  price, payment status, trip status, manager) from the Trips page.
- Admin can edit a staff member's own fields (name, email, phone, region,
  status, capacity) from the Staff page.
- Admin can edit a customer's own fields (name, email, phone) from a
  restructured, account-centric Customers page.
- Admin can permanently delete a trip, a staff member, or a customer. No
  archive/soft-delete layer — delete is a real, irreversible delete behind a
  confirmation dialog.
- **The one universal rule:** nothing tied to a trip that is currently
  "live" — `tripStatus` is `"Boarding Soon"` or `"In Progress"` (the same
  two statuses `src/app/(portal)/admin/overview/page.tsx` already groups
  as `LIVE_TRIP_STATUSES`) — can be deleted. A trip itself can't be deleted
  while live; a staff member managing a live trip can't be deleted; a
  customer who owns a live trip can't be deleted. Everyone and everything
  else is deletable.
- Deleting a customer deletes their account and, subject to the rule above,
  all of their bookings (and each booking's itinerary/checkpoints/
  documents/messages/payments).
- Deleting a staff member deletes their account and their own checkpoints/
  documents/messages, but never deletes a booking they manage — their other
  (non-live) bookings are unassigned (`managerId` set to `null`,
  reading as "Unassigned" the same way an unmanaged trip already does).
- The Customers page becomes one row per customer account (not one card per
  booking), since Edit/Delete now act on the account, not a single booking.

## Non-Goals

- No archive, soft-delete, trash, or restore flow of any kind — explicitly
  ruled out in favor of a real delete.
- No bulk/multi-select delete or edit.
- No audit log of who edited or deleted what.
- No self-service profile editing from the staff or customer portals (a
  separate, already-identified future feature).
- No change to how a trip's customer is chosen — `customerId` is not an
  editable field on a booking.
- No admin control over a staff member's `rating` — it reflects service
  history, not something an admin sets by hand, so it stays read-only, same
  as today.

## Anti-Goals

This would be a failure even if it technically ran:
- Any path that deletes or mutates a live ("Boarding Soon" or "In
  Progress") trip's data.
- A delete that removes the Prisma `User`/`Booking` row but leaves the
  matching Supabase Auth user able to log in (or vice versa) — the two
  must be deleted together.
- A customer delete that silently drops a trip's itinerary/payments/
  documents without the admin having been warned in the confirmation
  dialog.

## Constraints

- Postgres via Prisma; no `onDelete` behavior is currently declared on any
  relation (default is effectively "block the delete") — cascades needed
  here require a schema migration, not just application code.
- `Checkpoint.staffId`, `Document.uploadedBy`, `Message.senderId`, and
  `Message.receiverId` are required (non-nullable) relations — a delete
  cannot leave them dangling; they must cascade with their owning user.
- Staff accounts and customer accounts are both `User` rows (`role`
  discriminates them) — editing/deleting them shares a data shape with
  different field subsets and different cascade behavior per role.
- Every account (staff or customer) has a matching Supabase Auth user,
  created by `createUserWithRole`. Deleting the account must also delete
  that Auth user (`supabaseAdmin.auth.admin.deleteUser`), and editing an
  account's email must also update the Auth user's email
  (`supabaseAdmin.auth.admin.updateUserById`), to keep the two in sync —
  exactly as `createUserWithRole` keeps them in sync today on creation.

## Approaches

**Edit UI:**
1. Extend the existing view-only `BookingDetailModal`/`StaffCard` with an
   in-place "edit mode" toggle.
2. **(Chosen)** Dedicated edit modal per entity (`EditBookingModal`,
   `EditStaffModal`, `EditCustomerModal`), mirroring the existing
   `NewBookingModal`/`InviteStaffForm` pattern, pre-filled with current
   values.
3. Inline, click-to-edit fields directly on the card/row, no modal.

(1) conflates two already-reviewed, well-tested components' concerns and
risks regressing the view path. (3) is a much bigger UX departure from
this codebase's all-modal interaction pattern than anything requested.
(2) matches how this codebase already separates create (`NewBookingModal`)
from view (`BookingDetailModal`) — same split, one more mode. Chosen.

**Delete cascade mechanics:**
1. Application-level manual cascading deletes, each wrapped in a
   `$transaction` that deletes children before parents.
2. **(Chosen)** Schema-level `onDelete: Cascade` on the relations named
   above, migrated once; each delete action becomes a single
   `prisma.user.delete(...)` or `prisma.booking.delete(...)` call.

(1) avoids a migration but is more code, easier to get the deletion order
wrong in, and isn't atomic unless hand-wrapped every time. (2) pushes the
correctness burden onto Postgres once, at the schema level, where it can't
be forgotten in a future action. Chosen.

## Decided (by the admin, in conversation)

- Delete is real and permanent — no archive/restore layer.
- The live-trip block is universal: a trip, its manager, and its customer
  are all protected from deletion while that trip is "Boarding Soon" or
  "In Progress." Everything else is freely deletable.
- The Customers page restructures to one row per customer account.

## Decided (by the builder-check review, settled without changing intent)

- **Delete ordering, Prisma ↔ Supabase Auth:** delete the Supabase Auth
  user first, then the Prisma row (cascading) second. If the Prisma delete
  then fails, surface the error to the admin rather than retrying
  silently — the account can no longer log in either way (the safe
  failure state), the stale Prisma row stays visible, and the admin can
  retry. Reversing this order (Prisma row first) risks the worse failure:
  data gone but the account can still log in against a now-missing
  profile.
- **Update ordering, `updateUser`'s email sync:** update the Prisma row
  first (cheap to reverse), then the Supabase Auth email second. If the
  Auth update fails, revert the Prisma email change back to its original
  value and surface the error — neither system ends up out of sync. If the
  Prisma update itself fails, nothing has happened on either side.
- **Race between the live-trip check and the delete:** both `deleteBooking`
  and `deleteUser` re-check `tripStatus` inside the same `$transaction`
  that performs the delete, not as a separate earlier query — closes the
  window where a trip could flip to "live" between the check and the
  commit. The Anti-Goals section treats this rule as zero-tolerance, so
  the check and the delete happen atomically.
- **No separate "View" button for Staff:** `StaffCard` already shows every
  staff account field (name, status, region, rating, capacity) plus their
  currently-managed trips — a View modal would just repeat the card.
  Staff gets Edit and Delete only; the card itself remains the view.

## What's Left to the Builder

### Schema changes (migration required)

Add `onDelete: Cascade` to:
- `ItineraryItem.booking`, `Checkpoint.booking`, `Document.booking`,
  `Message.booking`, `Payment.booking` — so deleting a `Booking` cascades
  to all of its own child records.
- `Booking.customer` (the `customerId` relation) — so deleting a customer
  `User` cascades to all of their bookings (which then cascade further via
  the rule above).
- `Checkpoint.staff`, `Document.uploader`, `Message.sender`,
  `Message.receiver` — so deleting any `User` cascades to records where
  they are the acting/participating party, whether they're a staff member
  or a customer.

Leave `Booking.manager` (the `managerId` relation) **without** cascade —
deleting a staff member must never delete a booking they manage. The
delete action nulls `managerId` on their other bookings itself, before the
user row is deleted.

### Server actions (new, in `src/app/(portal)/admin/actions.ts` unless a
better home emerges)

- `updateBooking(id, fields)` — admin-only, validates and updates the
  editable booking fields listed in Goals.
- `deleteBooking(id)` — admin-only; a booking has no Auth user, so this is
  a single Postgres `$transaction` that re-reads `tripStatus` and returns
  an error without deleting if it's `"Boarding Soon"` or `"In Progress"`,
  otherwise cascading-deletes the `Booking` row — closing the check-then-
  delete race entirely inside the database.
- `updateUser(id, fields)` — admin-only, shared for staff and customers;
  field set depends on `role`; updates the Prisma row first, then, if
  `email` changed, calls `supabaseAdmin.auth.admin.updateUserById` (an
  external call, necessarily outside any Postgres transaction) —
  reverting the Prisma email change and reporting an error if that call
  fails.
- `deleteUser(id)` — admin-only, shared for staff and customers. The
  Supabase Auth call can't share a Postgres transaction, so the sequence
  is: (1) inside one `$transaction`, re-read live-trip status and either
  abort with an error or perform every Prisma-side change (null out
  `managerId` on a staff member's other bookings, if applicable) while
  leaving the `User` row itself untouched; (2) once that transaction
  commits clean, delete the Supabase Auth user; (3) delete the `User` row
  (cascading to bookings for a customer, or to checkpoints/documents/
  messages for staff). A failure at step 3 is reported to the admin per
  the ordering decision above — the account's Auth user is already gone,
  which is the safe failure state.
  - `role === "customer"`: the live-trip check in step 1 looks at
    `bookingsAsCustomer`.
  - `role === "staff"`: the live-trip check in step 1 looks at
    `bookingsAsManager`; step 1 also nulls `managerId` on their other
    bookings.

  This still leaves a narrow window, between step 1's commit and step 3's
  delete, where a new booking could in theory be created against this
  user. Closing that fully would mean locking the user row for the
  duration of an external API call — accepted as a residual risk for this
  admin-only, low-traffic tool rather than engineered away.

### UI

- Trips table: add Edit and Delete icon buttons next to the existing
  Inspect button on each row (View already exists via Inspect).
- Staff cards: add Edit and Delete icon buttons (none exist today). No
  separate View — the card already shows every staff account field.
- Customers page: restructure the query to one row per `User` where
  `role === "customer"`, including their booking count; add View (opens a
  new `CustomerProfileModal` showing account fields plus a list of their
  bookings, each still clickable into the existing `BookingDetailModal`),
  Edit, and Delete.
- One reusable confirm-delete dialog component, used by all three delete
  buttons, with entity-specific warning copy (e.g. a customer's dialog
  names how many bookings will be removed with them; a staff member's
  names that their other bookings will be unassigned).
- The Customers page's `?q=` search currently filters by booking fields
  (customer name, destination, booking code) via `bookingSearchFilter`.
  Once the page is account-centric, change it to filter by customer name/
  email instead — searching by destination still works from the Trips
  page.

### Left open for the builder to decide, with no behavior change expected

- Exact icon choices for View/Edit/Delete per button (follow existing
  `Icon` usage conventions).
- Exact wording of each confirm-dialog's warning copy.
- Whether `updateUser`/`deleteUser` live in `actions.ts` directly or a new
  `src/app/(portal)/admin/user-actions.ts`, if `actions.ts` would grow
  unwieldy.
