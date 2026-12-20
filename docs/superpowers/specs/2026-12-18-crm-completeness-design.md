# CRM Completeness Design

**Intent:** Close the gap between TravelPro's current booking-ops portal and a "proper" travel CRM, across the 11 items identified in review: payments (dummy gateway), real document storage, real-time messaging, email notifications, an audit log, deeper reporting, server-backed search, a finer staff-permission tier, calendar views, self-service password reset, and soft-delete/undo.

**Decisions already made by the user:**
- Payments: build the data model and admin/customer UI now, but the actual charge is a mock gateway that always succeeds. Real gateway (Stripe etc.) integration is explicitly deferred.
- Messaging: real-time (not refresh-based).
- Notifications: sent via SMTP credentials the user configures (same SMTP server they'd point Supabase's custom SMTP at), not a new provider account.
- Roles: finer staff tiers only (senior/junior), not multi-tenancy. Multi-tenancy is out of scope entirely — it would mean rebuilding the data model around an `Agency`/`Organization` boundary and is treated as a separate future project, not part of this one.

## Goals
- Every one of the 11 items above is real and backed by the database — no new placeholder pages.
- Every new feature follows this codebase's existing patterns: Server Components for reads, Server Actions for writes with a caller-identity check at the top, Vitest + Testing Library coverage, `tsc --noEmit` clean.
- Changes are additive to the existing schema/portals wherever possible; nothing here removes or renames an existing page's primary purpose except the two pages messaging subsumes (see below).

## Non-goals / anti-goals
- No real payment gateway integration (explicitly deferred by the user).
- No multi-tenancy / multi-agency support.
- No file-type validation beyond a size/extension allowlist, no virus scanning, no versioned documents.
- No actual cron/scheduler infrastructure for reminder emails — the endpoint and logic are built; wiring a platform cron (Vercel Cron, etc.) to call it is a deployment-time step outside this repo's code.
- No new client-side routing/calendar libraries — the calendar view is a small custom grid, consistent with this codebase's preference for no new dependencies when a simple one works.

## Approaches considered (where there was a real choice)
- **Messaging transport:** refresh-based (matches every existing page, zero new infra) vs. Supabase Realtime (true live updates, needs RLS + a publication change). User picked Realtime — documented below with the specific Postgres/Supabase configuration this requires, since getting RLS wrong here is a real security risk (anyone with the anon key could otherwise subscribe to everyone's messages).
- **Soft-delete enforcement:** filter `deletedAt: null` at every call site (explicit, but touches ~15+ existing queries and is easy to forget on a new one) vs. a Prisma Client Extension that injects the filter centrally for the two affected models. Going with the extension — one place to get it right, with an explicit escape hatch (`prismaWithDeleted`) for the new Trash view.
- **RBAC granularity:** a new `role` value (e.g. `senior_staff`) vs. a secondary field on top of the existing `staff` role. A new role value would require touching every place that currently does `role === "staff"` (nav config, middleware, session helpers) to also accept the new value — a new `staffRank` field on `User`, read only by the two new things that care about it, is strictly additive.

## Per-feature design

### 1. Payments (dummy gateway)
- `src/lib/payments/mock-gateway.ts`: `chargeMock({ amount }): Promise<{ success: true; gatewayTxnId: string }>` — always succeeds, returns a `mock_<uuid>` transaction id. This is the one function a real gateway integration replaces later.
- `src/app/(portal)/admin/payments-actions.ts`: `recordPayment(bookingId, amount)` — admin-only. Calls the mock gateway, writes a `Payment` row (`status: "succeeded"`, `paidAt: now`), then recomputes `Booking.paymentStatus` from `sum(Payment.amount where status=succeeded)` vs `Booking.totalPrice`, using this codebase's three existing literal values exactly: `"Pending"` (sum is 0, matching `createBooking`'s initial value), `"Partially Paid"` (0 < sum < total), `"Paid in Full"` (sum >= total) — see `PAID_PAYMENT_STATUSES` in `src/lib/admin/booking-status.ts`.
- Admin booking detail modal gets a "Payments" section: list of past payments + a "Record Payment" form (amount input).
- Customer `/customer/my-trip` page gets a read-only payment history list per booking (replacing the current bare `paymentStatus` text with real `Payment` rows plus the status label).

### 2. Document upload/storage
- New private Supabase Storage bucket `documents`, created via a one-time setup script (`prisma/setup-storage.ts`, run once, not committed as a migration since Storage buckets aren't part of Prisma's schema).
- `Document.fileUrl` changes meaning from "public URL" to "storage object path" (e.g. `bookings/<bookingId>/<uuid>-<filename>`). A Prisma migration renames nothing (column stays `fileUrl`) but existing seeded rows (the 3 dummy-PDF documents) are re-seeded to point at a real uploaded object so the demo still works.
- `src/app/(portal)/admin/documents-actions.ts`: `uploadDocument(bookingId, type, title, formData)` — admin-only, reads the `File` from `FormData`, uploads via a service-role Supabase client to `documents/bookings/<bookingId>/...`, creates the `Document` row.
- Everywhere a document is currently linked to (`customer/wallet`, `staff/vouchers`, admin), the page now calls `supabase.storage.from("documents").createSignedUrl(path, 3600)` server-side before rendering the link, instead of using `fileUrl` directly.
- Admin booking detail modal gets an "Upload Document" button (type select + title + file input).

### 3. Real-time messaging
- Subsumes the current `/customer/manager` contact card and `/staff/inbox` contact list — both become real chat UIs over the existing `Message` model (`bookingId`, `senderId`, `receiverId`, `messageText`, `isRead`), scoped to one thread per booking (customer ↔ that booking's manager).
- `/customer/manager`: manager's contact info (unchanged) + a chat thread for the customer's active booking (reusing `pickActiveBooking`).
- `/staff/inbox`: list of threads, one per customer the staff manages (grouped by booking), each showing the latest message preview and an unread badge; clicking opens the thread.
- New shared client component `src/components/chat/message-thread.tsx`: renders messages, a send box, and subscribes to Supabase Realtime for new rows on that `bookingId`.
- New server action `src/app/(portal)/shared/messages-actions.ts`: `sendMessage(bookingId, text)` — resolves the caller's role/id, verifies they are either the booking's customer or its manager, inserts the `Message` row (sender/receiver inferred from caller vs. the other party), marks the other party's prior unread messages as read when they open the thread (`markThreadRead(bookingId)`).
- **Realtime configuration required** (documented as a one-time setup step, not app code): enable Row Level Security on `messages` with a policy `USING (auth.uid() = "senderId" OR auth.uid() = "receiverId")` — quoted camelCase, since `Message.senderId`/`receiverId` have no `@map` in `schema.prisma` and are therefore real camelCase Postgres columns, not `snake_case` — and add the table to the realtime publication (`ALTER PUBLICATION supabase_realtime ADD TABLE messages;`). Without both, either nobody receives realtime updates (no publication) or everybody could subscribe to everyone's messages (RLS off). Inserts via Prisma still trigger realtime delivery — Postgres logical replication doesn't care which client wrote the row.
- `/staff/inbox`'s thread list query must filter to `booking.managerId === caller.id` (mirroring every other staff page), never all bookings system-wide.

### 4. Email notifications (custom SMTP)
- Clarifying the user's choice: Supabase Auth's built-in emails (confirmation, OTP, invite) are separate from arbitrary business emails like "your trip is booked." To send the latter, the app needs its own SMTP transport — using the **same SMTP credentials** the user points Supabase's custom SMTP setting at (so there's one SMTP account, two consumers: Supabase Auth for auth emails, this app for business emails), not a new provider.
- New env vars: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`. The user supplies these once (added to `.env`, never echoed back).
- `src/lib/email/send.ts`: `sendEmail({ to, subject, html })` using `nodemailer.createTransport`.
- Three trigger points, each a plain function call added at the end of an existing action: booking created (`createBooking` in admin actions) → email to the customer; a booking's manager is set/changed (`updateBooking`, and the extended `reassignBookingManager` from §8 — see note there) → email to the newly assigned staff member, **only when `managerId` actually changed** (compare the booking's `managerId` before and after the update; most `updateBooking` calls touch price/status/dates and must not fire this email); a new `src/app/api/cron/checkpoint-reminders/route.ts` queries checkpoints with `scheduledTime` within the next 24h, `isCompleted: false`, `reminderSentAt: null`, emails the checkpoint's customer, sets `reminderSentAt`. (Requires a new `Checkpoint.reminderSentAt DateTime?` column.) This route checks a shared secret in an `Authorization` header against a new `CRON_SECRET` env var, using a timing-safe comparison (`crypto.timingSafeEqual`, not `===`), not a user session, since it's meant to be hit by a scheduler, not a browser.

### 5. Audit log
- New model: `AuditLog { id, actorId, actorName, action, entityType, entityId, summary, createdAt }`, with `@@index([createdAt])` and `@@index([entityType])` for the paginated/filterable activity page.
- `src/lib/audit/log.ts`: `recordAudit({ actorId, actorName, action, entityType, entityId, summary })` — a plain insert, called at the end of every existing admin mutation (`createBooking`, `updateBooking`, `deleteBooking`, staff/customer create/update/delete, `recordPayment`, `uploadDocument`) plus the new `markCheckpointComplete` (staff) and `reassignBookingManager` (senior staff). `summary` is a short human-readable line built by the caller (e.g. `"Changed trip status from Upcoming to Boarding Soon"`), not an automatic diff — keeps the log readable without a generic diffing engine.
- New admin page `/admin/activity`, new nav entry: paginated, newest-first, filterable by entity type.

### 6. Reporting
- `/admin/reports` gets a date-range filter (reusing the date-input pattern from the existing booking modals) applied to the existing revenue chart and a new per-manager table (bookings count, revenue total, in the selected range).
- CSV export: `src/app/api/admin/reports/export/route.ts` (GET, admin-session-checked — note `/api/*` isn't covered by `middleware.ts`'s matcher, so this route checks `getSessionRole` itself), streams a CSV of bookings in the selected range. A "Export CSV" link/button triggers the browser download.

### 7. Search
- **Correction from the original gap list**: `/admin/trips` and `/admin/customers` already do real server-side search — `src/lib/admin/booking-search.ts`'s `parseSearchQuery`/`bookingSearchFilter`/`customerSearchFilter` feed a Prisma `contains` (case-insensitive) `where` clause from the topbar's `?q=` param (wired through `PortalShell`'s `SEARCHABLE_PATHS`). The actual gap is narrower: **`/admin/staff` has no search at all** — `PortalShell`'s `SEARCHABLE_PATHS` doesn't include it, and its page does an unfiltered `findMany`.
- Fix: add `/admin/staff` to `SEARCHABLE_PATHS` in `src/components/portal-shell.tsx`; rename `customerSearchFilter` to `accountSearchFilter` in `booking-search.ts` (it's already generic — name/email `contains` — nothing about it is customer-specific) and update its one existing call site (`customers/page.tsx`) plus its test; use it from the staff page's `?q=` the same way `trips/page.tsx` already does for bookings.

### 8. Finer staff roles (senior/junior)
- New field `User.staffRank` enum (`junior` default, `senior`), meaningful only when `role = staff`.
- Admin's edit-staff modal gets a rank dropdown.
- New staff page `/staff/team-overview` (nav entry shown only when `staffRank === "senior"`): read-only view of every staff member's assigned trips and pending checkpoints.
- `reassignBookingManager` **already exists** in `src/app/(portal)/admin/actions.ts` (admin-only today, used by `booking-detail-modal.tsx`). This task extends that existing function's auth check in place — from "admin only" to "admin, or a staff caller with `staffRank === 'senior'`" — rather than creating a second, differently-scoped function of the same name. If it needs to move out of `admin/actions.ts` so the staff portal can import it without importing admin-only code alongside it, move it to a shared location (e.g. `src/lib/bookings/reassign.ts`) and update the existing admin call site's import. Either way there is exactly one `reassignBookingManager`, and it fires the §4 "manager changed" email and the §5 audit log entry.
- `navConfig` (`src/config/nav.ts`) is currently a static `Record<UserRole, RoleNav>`; the `/staff/team-overview` entry's visibility can't be a static constant anymore. The portal layout (`src/app/(portal)/layout.tsx`) already fetches the signed-in user's Prisma row for `name`/`avatarUrl` — add `staffRank` to that `select`, and compute the staff `pages` array per-request (base pages, plus `team-overview` appended when `staffRank === "senior"`) instead of reading `navConfig.staff.pages` directly.

### 9. Calendar views
- `/admin/calendar` (new nav entry): custom month-grid component, no new dependency, showing booking start/end dates and checkpoint times as day entries; click a day for an agenda list.
- `/staff/calendar` (new nav entry): same component, scoped to the signed-in staff member's own bookings/checkpoints.
- Customer portal is explicitly skipped — the existing `/customer/itinerary` timeline already covers that need.

### 10. Self-service password reset
- `/forgot-password`: email input, calls `supabase.auth.resetPasswordForEmail(email, { redirectTo: ".../reset-password" })`.
- `/reset-password`: new-password form, calls `supabase.auth.updateUser({ password })` once Supabase's redirect has established a recovery session client-side.
- `middleware.ts` matcher gains both routes, treated like `/login`/`/register` (public, redirect away if already authenticated).
- `/login` gets a "Forgot password?" link.

### 11. Soft-delete / undo
- New nullable `deletedAt DateTime?` on `Booking` and `User`.
- A Prisma Client Extension (applied once in `src/lib/prisma.ts`) auto-injects `deletedAt: null` into `findMany`/`findFirst`/`count` **and** `findUnique`/`findUniqueOrThrow` for those two models on the default `prisma` export. `findUnique` can't filter on a non-unique field directly, so the extension must reroute `findUnique`(`OrThrow`) calls on `User`/`Booking` to `findFirst`(`OrThrow`) with the same `where` plus `deletedAt: null` merged in — otherwise a soft-deleted row still appears via every `findUnique` call site this codebase already has (the booking-detail lookups, the portal layout's profile fetch, `active-trip.ts`'s booking checks, `staff/actions.ts`, `register/actions.ts`, `user-actions.ts`, and more). A second export, `prismaWithDeleted`, is the plain (unextended) client, used only by the new Trash page and the restore action. Note for the implementer: once `prisma` is the result of `base.$extends(...)`, its type is no longer plain `PrismaClient` — update `src/lib/prisma.ts`'s dev-mode global-cache variable's type accordingly, and make sure `prismaWithDeleted` is derived from the pre-extension `base` client, not re-wrapped.
- `deleteBooking`/`deleteUser` actions change from a hard Prisma `delete` to setting `deletedAt: now()`. For users, the Supabase Auth account is also banned (`auth.admin.updateUserById(id, { ban_duration: "87600h" })`, ~10 years) rather than deleted, so a restore can un-ban it.
- New admin page `/admin/trash` (new nav entry): lists soft-deleted bookings and users, each with a "Restore" button (`restoreBooking`/`restoreUser` — clears `deletedAt`, un-bans the Auth account for users).

## What's left to the builder
- Exact Tailwind classes / visual layout for every new page and modal — follow the existing admin/staff/customer portal's established card/table/modal patterns.
- Exact CSV column order for the reporting export.
- Exact wording of the three notification emails' subject/body.
