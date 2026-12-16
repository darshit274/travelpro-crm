# TravelPro: Admin Portal Design

## Intent and why

The Foundation plan (Plan 1) built auth, the data layer, Postgres RLS, and
a navigation shell with 13 placeholder pages across three roles. This plan
(Plan 2) replaces the five Admin placeholder pages with the real thing:
Overview, All Ongoing Trips, Customers & Bookings, Trip Managers (Staff),
and Revenue & Reports — the information architecture already validated in
the prototype — backed by real Postgres data via Prisma, plus the booking
detail/reassign-manager and new-booking-creation flows an admin actually
needs to run operations day to day.

It also closes two things Plan 1's final review flagged as blocking
prerequisites for whenever something exposes an "invite user" UI: this
plan's New Booking flow invites brand-new customers, and its Trip Managers
page invites new staff, so both the account-creation path and a working
invite-accept/set-password page have to ship together with it. And since
Plan 1's demo seed script only created three bare user accounts with no
bookings, this plan extends it with a few realistic sample bookings so the
new admin screens have something real to show a prospect.

## Goals

- **Overview page:** KPI cards (active trips, total booking value, staff
  coverage, urgent checkpoints) computed from real `bookings`/`checkpoints`
  rows; an active-trips snapshot table; a manager-workload widget.
- **All Ongoing Trips page:** a filterable table of all bookings (status
  filter chips, matching the prototype), each row opening the booking
  detail view.
- **Customers & Bookings page:** one directory card per booking, with
  customer and manager info, matching the prototype's card layout.
- **Trip Managers (Staff) page:** one card per staff user with their real
  assigned-booking count vs. capacity and a current-trips list; an "Invite
  Staff" action that reuses the existing `/api/users/invite` route exactly
  as Task 9 built it (role: staff), since that route's authorization
  matrix is already built and reviewed — no new auth logic duplicated. The
  route's request body stays `{email, name, role}` unchanged; `capacity`,
  `region`, `status`, and `rating` are never set by the admin at invite
  time in v1 (no editing UI exists for them either — see Decided).
- **Revenue & Reports page:** YTD revenue, average booking value,
  repeat-traveler rate, a monthly revenue chart, and a top-destinations
  panel — computed from `bookings.totalPrice`/`paymentStatus` (see
  Decided, below), matching the prototype's full reports layout.
- **Booking detail view:** customer profile info, itinerary timeline,
  manager info, and an admin-only reassign-manager control, as a real
  Server Action. No document/payment management here — the prototype's
  admin modal doesn't have those sections; they're Staff's job (Plan 3).
- **New Booking creation:** admin picks an existing customer by email, or
  types a new customer's name/email. A new customer is invited immediately
  via the existing `createUserWithRole` (no password — the invite path),
  and the booking is created right away against that new user's id. The
  booking and the customer both show **"Pending account setup"** until the
  invite is accepted — confirmed with you: create immediately, don't make
  admin wait for acceptance first.
- **`User.accountStatus` field** (`invited` | `active`): starts `invited`
  whenever an account is created via the invite path (customer or staff),
  flips to `active` the first time that user successfully logs in. One
  line added to the existing `signIn` Server Action from Plan 1 — chosen
  over querying Supabase's Auth API live on every page render, since this
  piggybacks on code this plan already touches and adds no new external
  calls to every list render.
- **Invite-accept/set-password flow:** an `/auth/callback` route that
  exchanges the invite link's code for a session, and a `/set-password`
  page where the invited user sets their real password, then lands on
  their normal `ROLE_HOME_PATH`. This is what actually makes "Pending
  account setup" resolve to "active."
- **Demo seed data:** a handful of sample bookings (with itinerary items
  and a few checkpoints) attached to the existing three demo accounts,
  plus one or two extra staff accounts (demo-only, no published
  password), so the new admin pages — including Trip Managers and
  reassign-manager, which need more than one manager to show anything
  real — have real content in the public demo.

## Non-goals (this plan)

- Document upload/management and payment recording — Staff's job (Plan 3),
  matching the prototype's own admin/staff split.
- Messaging/inbox — Staff and Customer territory (Plans 3/4).
- Real CSV export — decorative in the prototype; not built for real here.
- A live payment gateway or `payments`-table-driven revenue figures — v1
  revenue comes from `bookings` fields directly (see Decided).
- Editing a booking's core trip fields (destination, dates, package,
  price) after creation, or deleting bookings/customers — no such UI
  exists in the validated prototype; not added here.
- Admin-portal support for a staff member creating bookings — the
  prototype's "New Booking" button only appears on Admin pages. If Plan 3
  (Staff) needs this too, it reuses/extends this plan's Server Action;
  this plan doesn't speculate about that now.

## Anti-goals

- A second, parallel "pending customer" concept. An invited customer is a
  real `users` row and a real Supabase Auth account from the moment of
  creation — "pending" is only a derived display label off
  `accountStatus`, never a separate entity or table.
- A booking that exists with no real account behind its customer (e.g.
  storing raw contact info with no `users` row) — would contradict Plan
  1's settled "staff/admin-provisioned accounts only" model, which already
  implies every booking's customer is a real account, just possibly not
  yet activated.
- Any new direct-from-browser Supabase write to `bookings` that isn't
  covered by Plan 1's already-reviewed RLS policies. Every mutation in
  this plan goes through a Server Action using Prisma, the same pattern
  every write in Plan 1 used — this plan doesn't reopen the RLS boundary.
- Re-implementing the invite authorization matrix a second time. Staff
  invites go through the existing route; the only new authorization code
  this plan adds is for booking-specific actions (create, reassign), which
  check `getSessionRole() === "admin"` directly, the same simple pattern
  Plan 1's own Server Actions already use.

## Constraints

- Must use the exact five routes/nav entries Task 8 already shipped:
  `/admin/overview`, `/admin/trips`, `/admin/customers`, `/admin/staff`,
  `/admin/reports`. No renamed or new top-level admin routes.
- Must use `branding.appName`/`branding.primaryColor` from
  `src/config/branding.ts` wherever the admin UI shows app identity or
  accent color — Plan 1's final-review fix centralized this; this plan
  doesn't reintroduce hardcoded strings or colors.
- Must call the existing `createUserWithRole` (`src/lib/auth/admin.ts`)
  for any new account creation. No duplicate Supabase Admin API calls.
- New `/auth/callback` and `/set-password` routes are deliberately outside
  `src/middleware.ts`'s matcher (`/admin`, `/staff`, `/customer`, `/login`
  only) — they need to be reachable by a user who is mid-invite-acceptance,
  before the normal portal-routing logic applies. `/set-password` must
  still defend itself (redirect to `/login` if there's no session at all),
  the same defensive pattern `(portal)/layout.tsx` already uses.

## Approaches considered

**Data fetching:** Server Components querying Prisma directly (the
pattern Task 8's portal shell already uses) vs. a client-fetched API-route
layer. The latter would only earn its cost if something other than this
app needed to call these endpoints — nothing does. Server Components,
chosen.

**Pending-customer tracking:** a live Supabase Auth API check per render
vs. a `User.accountStatus` column flipped on first login. Chosen the
column (see Goals) — cheaper, and it reuses code this plan already has to
touch for the invite-accept flow.

**New-booking server logic, given a new customer needs inviting too:** a
Server Action calling `createUserWithRole` directly vs. the Server Action
making an HTTP call to its own `/api/users/invite` route. Direct call,
chosen — a server calling its own API route over the network is needless
overhead; the route's authorization matrix is for the Admin UI's staff
invite case (a standalone action, cleanly reused as-is), not for this
combined user+booking operation, which the existing route was never
designed to do atomically.

## Decided (as settled in this conversation)

- New Booking creates the invited customer and the booking in the same
  action, immediately — not gated on the customer accepting first (your
  call, confirmed).
- `accountStatus` lives on `User`, flips on first successful login via a
  small addition to the existing `signIn` action.
- Revenue figures are computed from `bookings.totalPrice`/`paymentStatus`,
  not the `payments` table (my call) — every booking has those fields;
  not every booking will have a `payments` row yet, since payment
  recording is Plan 3's job.
- "Export CSV" stays decorative (my call) — no real export in this plan.
- Trip Managers page gets an "Invite Staff" action, reusing the existing
  invite route as-is (my call) — the spec already decided "admin creates
  staff accounts," and this page is the natural home for it.
- A newly invited staff account gets sensible defaults for its profile
  fields (my call): `capacity` defaults to 5, `status` defaults to
  `"Online"`, `region` and `rating` stay `null` and render as
  "Unassigned" / "Not yet rated." No v1 UI edits these after creation —
  consistent with this plan's non-goal on editing. If that proves
  inadequate once the Staff portal (Plan 3) exists, it's a quick
  follow-up then, not a blocker now.
- Revenue inclusion rule (my call): `paymentStatus` takes one of `"Paid
  in Full"`, `"Partially Paid"`, or `"Pending"` (matching the prototype's
  wording). YTD Revenue and Average Booking Value count bookings whose
  `paymentStatus` is `"Paid in Full"` or `"Partially Paid"` — i.e., money
  has actually come in — and exclude `"Pending"`.
- "Urgent Checkpoints" rule (my call): a checkpoint counts as urgent when
  `isCompleted = false` and `scheduledTime` is within the next 24 hours.
  The seed data includes a couple of checkpoints scheduled close enough
  to trigger this, so the demo KPI shows real content instead of zero.

## What's left to the builder

- Exact `tripStatus`/`paymentStatus` string values used consistently
  across the seed data, the trip-status filter chips, and any badge-color
  mapping (the prototype used "In Progress," "Boarding Soon," "Upcoming" —
  these are free-text columns per Plan 1's schema, not an enum).
- The invite email's `redirectTo` wiring: adding an
  `options: { redirectTo }` to the existing `inviteUserByEmail` call, and
  the new `NEXT_PUBLIC_SITE_URL` env var it needs (with a local-dev
  default) to build that URL.
- Exact component breakdown for the five pages and the two modals/panels,
  following the prototype's existing markup/Tailwind classes.
- Exact Server Action signatures for `createBooking` and
  `reassignBookingManager`.
- The `/auth/callback` route's exact code-exchange mechanics with
  `@supabase/ssr`, and the `/set-password` page's form and Server Action.
- Exact sample data for the seed-script extension (how many bookings,
  what destinations/dates/itinerary items) — realistic enough for a demo,
  nothing more.
