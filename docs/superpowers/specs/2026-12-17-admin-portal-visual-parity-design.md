# Admin Portal Visual Parity — Design Doc

## Intent

The admin portal (built in the previous plan) works functionally but visually
diverges from `index.html` — the UI/UX prototype that is the source of truth
for this product's look. The biggest, most visible gap: no icon library was
ever wired up, so every icon in the admin portal is either invisible or
missing. Beyond that, the shared sidebar/topbar shell uses a different color
palette and corner radius than the prototype, avatar photos are never shown
even though the data model already supports them, and a few page layouts
split one prototype card into two. This plan restores visual parity across
all 5 admin pages and the shared portal shell (sidebar/topbar), and adds a
working customer/booking search in the topbar.

## Goals

- Every icon the prototype shows via Lucide (`data-lucide="..."`) renders as
  a real icon in the built app, via `lucide-react`.
- The shared sidebar/topbar shell (`src/components/portal-shell.tsx`, used
  by all three portals) matches the prototype's slate/sky palette, corner
  radius (`rounded-xl`/`rounded-3xl`), avatar-based user footer, and
  icon-button logout — not just admin pages, but staff/customer too, since
  it's one shared component.
- `User.avatarUrl` (already in the schema, never read anywhere in the admin
  UI) is shown wherever the prototype shows a photo: booking rows/cards,
  manager rows/cards, staff cards, the booking-detail modal, and the
  sidebar's own user footer. Falls back to an initial-letter circle
  (the pattern `StaffCard` already uses) when null.
- Every per-page layout mismatch found in recon (below) is fixed to match
  the prototype's structure.
- The topbar search box is wired to real, working search: it filters
  customers/bookings by customer name, destination, or booking code,
  matching the prototype's `filterBookings()` logic, on every admin page
  that lists bookings (Overview, Trips, Customers). The search box itself
  only renders on those three pages — hidden on Staff and Reports (which
  have no bookings list to search), since a visible-but-inert search box
  would read as broken rather than decorative.

## Non-Goals

- **Per-booking progress bar / "Day 3: Transfer to..." current-step
  narrative** shown in the prototype's trips table and KPI subtitle. This
  needs new data (`progress` %, free-text `currentStep`) that doesn't exist
  on `Booking`, and nothing in the real app currently updates it — that's a
  feature (likely belonging to a future Staff-portal checkpoint-completion
  plan), not a style fix. Left out of this pass entirely; the trips
  table/cards keep showing trip status + dates instead.
- **The topbar's "Quick Portal Switcher" dropdown.** Demo-only scaffolding
  that instantly swaps the whole app's role for prototype demo purposes;
  doesn't apply to a real, single-role-per-login product.
- **"Export CSV" button's actual functionality.** The button itself is
  added for visual parity (Goals, Reports page) but stays decorative, same
  as the prototype's own `onclick`-less button — no CSV generation.
- **The `/login` page.** Out of scope — this pass is the post-login portal
  (sidebar/topbar + the 5 admin pages) only.
- **New avatar upload/management UI.** `avatarUrl` is bound for display
  only; nothing in this plan adds a way for a user to set or change it.

## Approach

There's one sensible approach here: a systematic, page-by-page and
component-by-component pass that brings each piece in line with the
prototype's actual markup, informed by the recon already done against
`index.html`. The two decisions worth recording explicitly:

- **Icon library: `lucide-react`.** It's the official React port of the
  exact icon set `index.html` already uses via the `lucide` CDN script, so
  every `data-lucide="plane-takeoff"` in the prototype maps 1:1 to
  `<PlaneTakeoff className="..." />` with zero icon-name translation risk.
- **Search: topbar-driven, server-side, admin-only.** The prototype's
  search box lives in the topbar and filters whatever list the current page
  shows. The real implementation keeps that placement (so it stays visually
  where the prototype puts it) but drives a `?q=` URL param on the current
  admin page (same pattern Trips' `?status=` filter already uses), with the
  actual filtering done server-side via Prisma (`OR` on customer name,
  destination, `bookingCode`) — consistent with how every other admin list
  page already fetches data. The search box is rendered only on the three
  admin pages with a bookings list to search — Overview, Trips, Customers.
  It's hidden everywhere else: staff/customer portals (different roles
  entirely) and the admin Staff/Reports pages (same role, but no bookings
  list on screen) both get the same treatment, for the same reason.

## Recon: concrete mismatches found

**Shared shell (`src/components/portal-shell.tsx`, vs. `index.html` lines
~80–148, ~486–492):**
- Palette: `gray-*` throughout → should be `slate-*`/`sky-*`.
- Corners: `rounded-md` → `rounded-xl` (nav items), sidebar logo badge
  needs `bg-sky-600 text-white rounded-xl` with a `compass` icon.
- No user avatar image in the footer (prototype: `w-9 h-9 rounded-full`
  photo) — needs `avatarUrl` with an initials fallback.
- Logout is a full-width text button → prototype uses a small icon-only
  button (`log-out` icon, `hover:text-rose-600 hover:bg-rose-50`).
- Nav items have no icons at all — prototype gives every nav entry its own
  Lucide icon name (already present as plain strings in `src/config/nav.ts`,
  currently rendered as raw text/emoji via `{page.icon}` instead of mapped
  to a real icon component).
- Active nav state only tints the background — prototype uses a flatter
  `bg-sky-50 text-sky-700` for the active item, not a dynamic branding-color
  tint for the *admin shell specifically* (branding-color tinting stays
  correct where other plans already use it on action buttons; the nav
  highlight itself should match the prototype's own fixed sky treatment).
- Main content area has no `max-w-7xl mx-auto` centering the prototype
  uses.

**KpiCard (`src/components/admin/kpi-card.tsx`):** icon prop is passed to
a non-functional `data-lucide` attribute. Needs `lucide-react` icon
component lookup by name.

**AdminPageClient (`src/components/admin/admin-page-client.tsx`):** "New
Booking"-style button has no `plus` icon (prototype always pairs this
button with one); no visible hover-state color shift (prototype uses
`hover:bg-sky-700` on top of the solid brand color).

**BookingTable (`src/components/admin/booking-table.tsx`):** no customer
avatar image (`w-10 h-10 rounded-full`), no manager avatar
(`w-7 h-7 rounded-full ring-2 ring-white`), no explicit "Inspect" action
button in its own column (currently relies on row-click only, losing the
prototype's explicit affordance).

**Trips page (`src/app/(portal)/admin/trips/page.tsx`):** filter chips +
"Add Trip Booking" button currently render in a bare, uncarded row above a
*separate* white card (from `AdminPageClient`). Prototype puts both inside
one white card's header row (`flex justify-between`). Needs
`AdminPageClient` to accept an optional header-extra slot (or the page to
stop relying on `AdminPageClient`'s own header and build the combined
header itself, passing `renderBookings` the way Customers already does) —
exact mechanism is left to the implementation task, consistent with how
Task 7 of the previous plan solved a similar `AdminPageClient` gap.

**Customer cards (`src/components/admin/customer-booking-card.tsx`):** no
customer avatar (`w-12 h-12 rounded-2xl`) or manager avatar
(`w-6 h-6 rounded-full`); icons missing on the email/phone/destination
detail rows (`mail`/`phone`/`map-pin`).

**StaffCard (`src/components/admin/staff-card.tsx`):** uses an
initial-letter circle always, even though a real `avatarUrl` photo may
exist — should prefer the photo when present, matching every other
avatar spot's fallback rule. Missing the `#<bookingId>` tag on each managed
trip row (cosmetic parity only — no click/onclick needed since v1 has no
drill-in from this card).

**BookingDetailModal (`src/components/admin/booking-detail-modal.tsx`):**
already very close to the prototype structurally (grid layout, border/bg
colors, and the itinerary timeline's dot colors are already byte-identical
to the prototype's classes). Remaining gaps: close button is plain text
("Close") instead of an `x` icon button; no customer/manager avatar images;
Customer Details rows have no icon prefixing each line (`mail`/`phone`/
`users`/`credit-card`).

**NewBookingModal, Reports page, RevenueChart, TopDestinations:** already
close to the prototype (colors/structure largely match from the previous
plan's own parity work); only need the icon-wiring pass (close `x` icon,
`plus` icon on submit where applicable) and, on Reports, the new decorative
"Export CSV" button.

## What's left to the builder

- Exact Tailwind class strings for the shell rebuild (the recon above gives
  the target colors/radii; the implementer matches prototype lines
  precisely during implementation, the same way every page in the previous
  plan did).
- The exact mechanism for giving `AdminPageClient`-consuming pages a
  combined header (new optional prop vs. page-level restructuring) — pick
  whichever is more consistent with the existing `renderBookings` pattern.
- Seed data: optionally populate the demo accounts' `avatarUrl` with
  `pravatar.cc` URLs (matching the prototype's own fake photo URLs) so the
  demo looks as rich as the original — left as a nice-to-have, not a hard
  requirement, since real client deployments won't have photos until users
  set their own.
