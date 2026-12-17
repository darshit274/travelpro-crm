# Admin Portal Visual Parity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the admin portal's 5 pages and the shared portal shell (sidebar/topbar, used by all 3 portals) into visual parity with `index.html`, and add a working customer/booking search.

**Architecture:** A shared `Icon` component (backed by `lucide-react`) and a shared `Avatar` component are built first, since nearly every later task consumes one or both. The shared shell is rebuilt next (consuming both), then each admin page/component gets its own pass, in dependency order, ending with the cross-cutting search feature once every page's layout has settled.

**Tech Stack:** Next.js 14 (App Router), TypeScript, Tailwind CSS, `lucide-react` (new dependency), Prisma, Vitest + React Testing Library.

**Spec:** docs/superpowers/specs/2026-12-17-admin-portal-visual-parity-design.md

## Global Constraints

- Icon names are the exact kebab-case strings `index.html` uses in `data-lucide="..."` attributes (e.g. `"plane-takeoff"`, `"log-out"`, `"map-pin"`). Each maps 1:1 to its `lucide-react` PascalCase export (`PlaneTakeoff`, `LogOut`, `MapPin`).
- An unrecognized icon name must render nothing (not throw) — icon names are free-text strings passed around by several tasks, and a typo must not crash a page.
- Avatar fallback: when `avatarUrl` is null/empty, render a circle with the name's first character, uppercased, on `bg-sky-100 text-sky-700` (the pattern `StaffCard`/`CustomerBookingCard` already use) — never a broken `<img>`.
- `User.avatarUrl` (`prisma/schema.prisma`) is the only source for a photo; it is read-only in this plan, never written to by any UI.
- The primary action button pattern already in use (`style={{ backgroundColor: branding.primaryColor }}`) keeps using inline style for its background; any new hover effect on it must use `hover:brightness-90`, not a Tailwind `hover:bg-*` class, since a Tailwind class cannot override an inline `style`.
- Non-goals (do not build): per-booking progress bar / "current step" narrative text (no `progress`/`currentStep` field exists on `Booking`); the prototype's "Quick Portal Switcher" role-swap dropdown; a functional "Export CSV" button (decorative only, matching the prototype's own no-op button); any change to `/login`; any avatar upload/edit UI.
- The topbar search box renders only on 3 admin routes — `/admin/overview`, `/admin/trips`, `/admin/customers` — and is hidden everywhere else (admin Staff/Reports pages, and the staff/customer portals).

## Review Focus

- A real `User` row with `avatarUrl: null` (true for every seeded account unless Task 12 runs) must show the initials fallback everywhere an avatar is used, never a broken image icon or a crash.
- An empty or whitespace-only search query must show the page's full, unfiltered list, not zero results.
- A search query matching no booking/customer must show a sensible "no results" state, not a crash or stale data from the previous query.
- A booking with `managerId: null` (unassigned) must render its manager slot (name + avatar) as "Unassigned" wherever one appears (`BookingTable`, `CustomerBookingCard`), not throw on a null `manager`.
- An icon name with no matching `lucide-react` export (a plausible typo across the ~15 new icon call sites this plan adds) must render nothing at that call site, not crash the page.

---

### Task 1: Shared `Icon` component (`lucide-react` integration)

**Files:**
- Modify: `package.json` (add `lucide-react` dependency)
- Create: `src/components/shared/icon.tsx`
- Test: `tests/components/shared/icon.test.tsx`
- Modify: `src/components/admin/kpi-card.tsx`
- Modify: `tests/components/admin/kpi-card.test.tsx`

**Interfaces:**
- Produces: `Icon(props: { name: string; className?: string }): JSX.Element | null` — `name` is a kebab-case Lucide icon name; renders `null` when `name` doesn't match any `lucide-react` export.

- [ ] **Step 1: Write the failing test**

```tsx
// tests/components/shared/icon.test.tsx
// @vitest-environment jsdom
test("renders the matching lucide icon for a known kebab-case name", () => {
  const { container } = render(<Icon name="compass" className="w-5 h-5" />);
  expect(container.querySelector("svg")).not.toBeNull();
});

test("renders nothing for an unknown icon name", () => {
  const { container } = render(<Icon name="not-a-real-icon" />);
  expect(container.firstChild).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/components/shared/icon.test.tsx`
Expected: FAIL — `Icon` is not defined / module not found.

- [ ] **Step 3: Implement `Icon` in `src/components/shared/icon.tsx`**

`npm install lucide-react` first. Convert `name` from kebab-case to the PascalCase key `lucide-react` exports under (e.g. `"bar-chart-3"` → `"BarChart3"`) and look it up on the library's namespace import; render it with `className`, or return `null` if the lookup misses.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/components/shared/icon.test.tsx`
Expected: PASS

- [ ] **Step 5: Replace `KpiCard`'s non-functional `<i data-lucide={icon}>` with `<Icon name={icon} className="w-5 h-5" />`**

`src/components/admin/kpi-card.tsx` — same `icon` prop, now actually rendered.

- [ ] **Step 6: Add a test asserting `KpiCard` renders a real icon**

Extend `tests/components/admin/kpi-card.test.tsx` with an assertion that `container.querySelector("svg")` is not null for a known icon name.

- [ ] **Step 7: Run tests to verify they pass**

Run: `npm run test:unit`
Expected: PASS, no regressions.

- [ ] **Step 8: Commit**

---

### Task 2: Shared `Avatar` component

**Files:**
- Create: `src/components/shared/avatar.tsx`
- Test: `tests/components/shared/avatar.test.tsx`

**Interfaces:**
- Produces: `Avatar(props: { name: string; avatarUrl?: string | null; sizeClassName: string; roundedClassName?: string; colorClassName?: string }): JSX.Element` — `roundedClassName` defaults to `"rounded-full"`, `colorClassName` defaults to `"bg-sky-100 text-sky-700"`. Renders an `<img src={avatarUrl}>` when `avatarUrl` is a non-empty string, otherwise a `sizeClassName roundedClassName colorClassName` div containing `name.charAt(0).toUpperCase()`.

- [ ] **Step 1: Write the failing test**

```tsx
// tests/components/shared/avatar.test.tsx
// @vitest-environment jsdom
test("renders an img when avatarUrl is set", () => {
  const { container } = render(<Avatar name="Sarah Jenkins" avatarUrl="https://example.com/a.png" sizeClassName="w-10 h-10" />);
  expect(container.querySelector("img")?.getAttribute("src")).toBe("https://example.com/a.png");
});

test("renders the first-letter initial when avatarUrl is null", () => {
  render(<Avatar name="Sarah Jenkins" avatarUrl={null} sizeClassName="w-10 h-10" />);
  expect(screen.getByText("S")).not.toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/components/shared/avatar.test.tsx`
Expected: FAIL — `Avatar` is not defined.

- [ ] **Step 3: Implement `Avatar` in `src/components/shared/avatar.tsx`**

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/components/shared/avatar.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

---

### Task 3: Shared shell rebuild (`PortalShell` + nav icon config)

**Files:**
- Modify: `src/config/nav.ts`
- Modify: `src/components/portal-shell.tsx`
- Test: `tests/components/portal-shell.test.tsx`

**Interfaces:**
- Consumes: `Icon` (Task 1), `Avatar` (Task 2).
- `PortalShell`'s existing props (`badge`, `pages`, `userName`, `userRole`, `children`) are unchanged by this task — no new prop yet (search, Task 11, adds its own internal logic without a new prop).

- [ ] **Step 1: Update `src/config/nav.ts`'s `icon` field on every `NavPage` from emoji to the exact kebab-case Lucide name `index.html`'s `navConfig` uses**

admin: `"layout-dashboard"`, `"map"`, `"users"`, `"user-check"`, `"bar-chart-3"` (same order as the existing 5 entries). staff: `"briefcase"`, `"calendar-check"`, `"message-square"`, `"file-text"`. customer: `"plane"`, `"calendar-days"`, `"ticket"`, `"headphones"`.

- [ ] **Step 2: Write the failing test**

```tsx
// tests/components/portal-shell.test.tsx
// @vitest-environment jsdom
test("renders an icon and the label for each nav page", () => {
  render(<PortalShell badge="Admin Portal" pages={navConfig.admin.pages} userName="Alex Morgan" userRole="admin">{null}</PortalShell>);
  expect(screen.getByText("All Ongoing Trips")).not.toBeNull();
  expect(document.querySelectorAll("nav svg").length).toBe(navConfig.admin.pages.length);
});

test("renders the user's initial when no avatarUrl is passed", () => {
  render(<PortalShell badge="Admin Portal" pages={navConfig.admin.pages} userName="Alex Morgan" userRole="admin">{null}</PortalShell>);
  expect(screen.getByText("A")).not.toBeNull();
});
```

(`PortalShell` uses `usePathname()`, so this test needs `next/navigation`'s router mocked the same way other client-component tests in this repo already do — check `tests/components/admin/booking-table.test.tsx` or similar for the existing mocking pattern.)

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/components/portal-shell.test.tsx`
Expected: FAIL

- [ ] **Step 4: Rebuild `src/components/portal-shell.tsx` to match the prototype**

Target classes, from `index.html` lines ~87–146: outer `flex min-h-screen bg-slate-50`; `aside` → `w-64 bg-white border-r border-slate-200 p-5` (flex flex-col justify-between, unchanged); logo row gets a `p-2 bg-sky-600 text-white rounded-xl` badge containing `<Icon name="compass" className="w-5 h-5" />`; nav items → active `bg-sky-50 text-sky-700`, inactive `text-slate-600 hover:bg-slate-50 hover:text-slate-900`, both on `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition`, each with `<Icon name={page.icon} className="w-4 h-4" />` before the label; user footer → `flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50 border border-slate-100` containing an `Avatar` (`sizeClassName="w-9 h-9"`) plus name/role text, and a logout button restyled to `p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition` with `title="Logout"` and `<Icon name="log-out" className="w-4 h-4" />` replacing the "Sign out" text (the `<form action={signOut}>` submit mechanism is unchanged); header → `h-16 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between sticky top-0 z-20`, title text `text-base lg:text-lg font-extrabold text-slate-900 truncate`; main wrapper → `flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-6`.

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/components/portal-shell.test.tsx`
Expected: PASS

- [ ] **Step 6: Run the full suite to confirm `tests/app/portal-layout.test.ts` (which checks nav labels/hrefs, not icons) still passes**

Run: `npm run test:unit`
Expected: PASS, no regressions.

- [ ] **Step 7: Commit**

---

### Task 4: `AdminPageClient` — icon/hover on the primary button, optional combined header

**Files:**
- Modify: `src/components/admin/admin-page-client.tsx`
- Test: `tests/components/admin/admin-page-client.test.tsx`

**Interfaces:**
- Consumes: `Icon` (Task 1).
- Produces: a new optional prop `headerExtra?: React.ReactNode`, rendered to the left of the primary button inside the same header row. When omitted, the header renders exactly as today (button right-aligned, nothing to its left) — existing consumers (Overview, Task 5/6 of the previous plan) are unaffected.

- [ ] **Step 1: Write the failing test**

```tsx
// tests/components/admin/admin-page-client.test.tsx
// @vitest-environment jsdom
test("renders headerExtra to the left of the primary button when provided", () => {
  render(<AdminPageClient bookings={[]} managers={[]} headerExtra={<span>Filter chips here</span>} />);
  expect(screen.getByText("Filter chips here")).not.toBeNull();
});

test("primary button includes a plus icon", () => {
  const { container } = render(<AdminPageClient bookings={[]} managers={[]} />);
  expect(container.querySelector("button svg")).not.toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/components/admin/admin-page-client.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement the changes in `src/components/admin/admin-page-client.tsx`**

Add the `plus` icon before the button's label text; add `hover:brightness-90` to the button's className (per Global Constraints — inline-style background can't take a Tailwind `hover:bg-*`). Add the `headerExtra` prop; render the header row as `<div className="p-4 border-b border-slate-100 flex items-center justify-between">{headerExtra ?? <div />}<button>...</button></div>` so the button stays right-aligned via `justify-between` whether or not `headerExtra` is present.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/components/admin/admin-page-client.test.tsx`
Expected: PASS

- [ ] **Step 5: Run the full suite to confirm Overview/Trips/Customers' existing tests (none of which pass `headerExtra`) still pass unchanged**

Run: `npm run test:unit`
Expected: PASS, no regressions.

- [ ] **Step 6: Commit**

---

### Task 5: `BookingTable` — avatars and an explicit action button

**Files:**
- Modify: `src/components/admin/booking-table.tsx`
- Modify: `src/lib/admin/booking-rows.ts`
- Test: `tests/components/admin/booking-table.test.tsx`

**Interfaces:**
- Consumes: `Avatar` (Task 2).
- Produces: `BookingRowData` gains two new optional fields: `customerAvatarUrl: string | null` and `managerAvatarUrl: string | null`. `toBookingRowData`'s input type `BookingWithRelations` (`src/lib/admin/booking-rows.ts`) widens `customer`/`manager` to also carry `avatarUrl: string | null` (already selected by every existing Prisma query via `include: { customer: true, manager: true }` — no query changes needed, only the type/mapper).

- [ ] **Step 1: Write the failing test**

```tsx
// tests/components/admin/booking-table.test.tsx
// @vitest-environment jsdom
test("renders a customer avatar and an Inspect button per row", () => {
  const booking = { /* ...existing fixture fields..., */ customerAvatarUrl: null, managerAvatarUrl: null };
  render(<BookingTable bookings={[booking]} onSelectBooking={() => {}} />);
  expect(screen.getByText("Inspect")).not.toBeNull();
});

test("renders without throwing when managerName is \"Unassigned\" and managerAvatarUrl is null", () => {
  const booking = { /* ...existing fixture fields..., */ managerName: "Unassigned", customerAvatarUrl: null, managerAvatarUrl: null };
  render(<BookingTable bookings={[booking]} onSelectBooking={() => {}} />);
  expect(screen.getByText("Unassigned")).not.toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/components/admin/booking-table.test.tsx`
Expected: FAIL

- [ ] **Step 3: Add the two fields to `BookingRowData` and to `toBookingRowData`/`BookingWithRelations` in `src/lib/admin/booking-rows.ts`**

`toBookingRowData` reads `booking.customer.avatarUrl` / `booking.manager?.avatarUrl ?? null`.

- [ ] **Step 4: Update `src/components/admin/booking-table.tsx`**

Add an `Avatar` (`sizeClassName="w-10 h-10"`) before the customer name/id block; add an `Avatar` (`sizeClassName="w-7 h-7"`) before the manager name; add a right-aligned "Inspect" `<button onClick={() => onSelectBooking(booking.id)} className="px-3 py-1.5 bg-slate-100 hover:bg-sky-600 hover:text-white text-slate-700 rounded-xl text-xs font-bold transition">` column, keeping the existing row-level `onClick` too (so either click target works).

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/components/admin/booking-table.test.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

---

### Task 6: Trips page — combined filter+button header

**Files:**
- Modify: `src/app/(portal)/admin/trips/page.tsx`
- Modify: `tests/app/admin/trips.test.ts`

**Interfaces:**
- Consumes: `AdminPageClient`'s `headerExtra` prop (Task 4).

- [ ] **Step 1: Move the existing filter-chip `<Link>` row out of its own bare `<div>` and into `AdminPageClient`'s `headerExtra` prop**

Remove the page's own wrapping `<div className="space-y-6">...<div className="flex flex-wrap gap-2">` structure around the chips; pass that same chips markup as `<AdminPageClient ... headerExtra={<div className="flex flex-wrap gap-2">...chips...</div>}>`.

- [ ] **Step 2: Update `tests/app/admin/trips.test.ts` if it asserts on the old DOM structure**

Read the existing test first; update only what actually breaks (the filter/status-filtering behavior itself is unchanged, only where the chips render in the DOM tree changes).

- [ ] **Step 3: Run the test to verify it passes**

Run: `npx vitest run tests/app/admin/trips.test.ts`
Expected: PASS

- [ ] **Step 4: Commit**

---

### Task 7: Customers page / `CustomerBookingCard` — avatars and icon-prefixed rows

**Files:**
- Modify: `src/components/admin/customer-booking-card.tsx`
- Test: `tests/components/admin/customer-booking-card.test.tsx`

**Interfaces:**
- Consumes: `Icon` (Task 1), `Avatar` (Task 2), the two new `BookingRowData` fields (Task 5).

- [ ] **Step 1: Write the failing test**

```tsx
// tests/components/admin/customer-booking-card.test.tsx
// @vitest-environment jsdom
test("renders a customer avatar and icon-prefixed detail rows", () => {
  const booking = { /* ...existing fixture..., */ customerAvatarUrl: null, managerAvatarUrl: null };
  const { container } = render(<CustomerBookingCard booking={booking} onOpen={() => {}} />);
  expect(container.querySelectorAll("svg").length).toBeGreaterThan(0);
});

test("renders without throwing when managerName is \"Unassigned\" and managerAvatarUrl is null", () => {
  const booking = { /* ...existing fixture..., */ managerName: "Unassigned", customerAvatarUrl: null, managerAvatarUrl: null };
  render(<CustomerBookingCard booking={booking} onOpen={() => {}} />);
  expect(screen.getByText("Unassigned")).not.toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/components/admin/customer-booking-card.test.tsx`
Expected: FAIL (no icons currently rendered)

- [ ] **Step 3: Update `src/components/admin/customer-booking-card.tsx`**

Replace the hardcoded initial-circle with `<Avatar name={booking.customerName} avatarUrl={booking.customerAvatarUrl} sizeClassName="w-12 h-12" roundedClassName="rounded-2xl" />`; add `<Avatar name={booking.managerName} avatarUrl={booking.managerAvatarUrl} sizeClassName="w-6 h-6" />` before the manager name; prefix the destination line with `<Icon name="map-pin" className="w-3.5 h-3.5 text-sky-500" />`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/components/admin/customer-booking-card.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

---

### Task 8: `StaffCard` — prefer real avatar, add booking-id tag

**Files:**
- Modify: `src/components/admin/staff-card.tsx`
- Test: `tests/components/admin/staff-card.test.tsx`

**Interfaces:**
- Consumes: `Avatar` (Task 2). `StaffCard`'s `staff` prop gains `avatarUrl: string | null` (the page already fetches the full `User` row, so no query change needed — only the prop type and the call site in `src/app/(portal)/admin/staff/page.tsx` passing the field through).

- [ ] **Step 1: Write the failing test**

```tsx
// tests/components/admin/staff-card.test.tsx
// @vitest-environment jsdom
test("prefers a real avatar photo over the initial when avatarUrl is set", () => {
  const staff = { id: "s1", name: "Elena Rostova", region: null, status: null, rating: null, capacity: null, avatarUrl: "https://example.com/e.png" };
  const { container } = render(<StaffCard staff={staff} assignedBookings={[]} />);
  expect(container.querySelector("img")?.getAttribute("src")).toBe("https://example.com/e.png");
});

test("shows the booking id tag on each managed-trip row", () => {
  const staff = { id: "s1", name: "Elena Rostova", region: null, status: null, rating: null, capacity: null, avatarUrl: null };
  render(<StaffCard staff={staff} assignedBookings={[{ id: "b1", bookingCode: "TP-00001", customerName: "Sarah Jenkins", destination: "Bali" }]} />);
  expect(screen.getByText("#TP-00001")).not.toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/components/admin/staff-card.test.tsx`
Expected: FAIL

- [ ] **Step 3: Update `src/components/admin/staff-card.tsx`**

Replace the hardcoded initial-circle with `<Avatar name={staff.name} avatarUrl={staff.avatarUrl} sizeClassName="w-14 h-14" roundedClassName="rounded-2xl" />`. Add `bookingCode` to the `assignedBookings` item type, and render a right-aligned `<span className="text-[10px] font-bold text-sky-600">#{booking.bookingCode}</span>` on each managed-trip row.

- [ ] **Step 4: Update `src/app/(portal)/admin/staff/page.tsx`'s call site to pass `avatarUrl` and `bookingCode` through**

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/components/admin/staff-card.test.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

---

### Task 9: `BookingDetailModal` and `NewBookingModal` — icon close buttons, avatars, icon-prefixed rows

**Files:**
- Modify: `src/components/admin/booking-detail-modal.tsx`
- Modify: `src/components/admin/new-booking-modal.tsx`
- Modify: `src/app/(portal)/admin/actions.ts` (`getBookingDetail`'s returned `BookingDetail` type)
- Test: `tests/components/admin/booking-detail-modal.test.tsx`
- Test: `tests/components/admin/new-booking-modal.test.tsx` (check whether this file already exists — extend it if so)

**Interfaces:**
- Consumes: `Icon` (Task 1), `Avatar` (Task 2).
- `BookingDetail`'s `customer`/`manager` objects gain `avatarUrl: string | null`.

- [ ] **Step 1: Write the failing test**

Extend the existing test file (check `tests/components/admin/booking-detail-modal.test.tsx` — create it if it doesn't exist yet) with: a case asserting the close button renders an `<svg>` (not the text "Close"); a case asserting an avatar `<img>`/initials element is present for the customer; a case with `detail.manager: null` asserting the modal renders "Unassigned" without throwing (Review Focus — unassigned manager).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/components/admin/booking-detail-modal.test.tsx`
Expected: FAIL

- [ ] **Step 3: Add `avatarUrl` to `getBookingDetail`'s returned customer/manager shape in `src/app/(portal)/admin/actions.ts`**

- [ ] **Step 4: Update `src/components/admin/booking-detail-modal.tsx`**

Replace the "Close" text button with `<Icon name="x" className="w-5 h-5" />` (no visible text, matching the prototype); add an `Avatar` (`sizeClassName="w-12 h-12" roundedClassName="rounded-2xl"`) next to the customer name; add an `Avatar` (`sizeClassName="w-10 h-10"`) next to the manager name — passing `name="Unassigned"`/`avatarUrl={null}` when `detail.manager` is `null`, so the existing "Unassigned" text keeps rendering alongside a consistent initials circle; prefix each Customer Details row with its matching icon — `mail`, `phone`, `users`, `credit-card` — each `<Icon className="w-3.5 h-3.5 text-slate-400">` (the payment row's icon stays `text-slate-400` even though its text is `text-emerald-700`, matching the prototype exactly).

- [ ] **Step 5: Update `src/components/admin/new-booking-modal.tsx`'s close button to use `<Icon name="x" className="w-5 h-5" />` instead of its current close control, matching the prototype's header (`index.html` lines ~216-219)**

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run tests/components/admin/booking-detail-modal.test.tsx tests/components/admin/new-booking-modal.test.tsx`
Expected: PASS

- [ ] **Step 7: Run the full suite (this task touches a Server Action's return type, so `tests/app/admin/actions.test.ts` must still pass unchanged)**

Run: `npm run test:unit`
Expected: PASS, no regressions.

- [ ] **Step 8: Commit**

---

### Task 10: Reports page — decorative "Export CSV" button

**Files:**
- Modify: `src/app/(portal)/admin/reports/page.tsx`
- Modify: `tests/app/admin/reports.test.ts`

**Interfaces:**
- Consumes: `Icon` (Task 1).

- [ ] **Step 1: Add a test asserting the button renders**

Extend `tests/app/admin/reports.test.ts` with an assertion for `screen.getByText("Export CSV")`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/app/admin/reports.test.ts`
Expected: FAIL

- [ ] **Step 3: Add the button next to the revenue chart's heading**

`<button className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-xs font-bold rounded-xl flex items-center gap-1.5"><Icon name="download" className="w-3.5 h-3.5" /> Export CSV</button>` — no `onClick`, purely decorative per Global Constraints.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/app/admin/reports.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

---

### Task 11: Working topbar search (Overview, Trips, Customers)

**Files:**
- Modify: `src/components/portal-shell.tsx`
- Modify: `src/app/(portal)/admin/overview/page.tsx`
- Modify: `src/app/(portal)/admin/trips/page.tsx`
- Modify: `src/app/(portal)/admin/customers/page.tsx`
- Test: `tests/components/portal-shell.test.tsx`
- Test: `tests/app/admin/overview.test.ts`
- Test: `tests/app/admin/trips.test.ts`
- Test: `tests/app/admin/customers.test.ts` (create if it doesn't exist — check first)

**Interfaces:**
- No new props on `PortalShell` — it determines whether to render the search box itself, from `usePathname()` against the fixed allowlist `["/admin/overview", "/admin/trips", "/admin/customers"]` (Global Constraints).
- Each of the three pages now reads `searchParams: { q?: string }` (alongside Trips' existing `status?: string`) and adds a Prisma `OR` filter when `q` is a non-empty, non-whitespace string: `{ customer: { name: { contains: q, mode: "insensitive" } } }`, `{ destination: { contains: q, mode: "insensitive" } }`, `{ bookingCode: { contains: q, mode: "insensitive" } }`.

- [ ] **Step 1: Write the failing tests**

`PortalShell`: search input renders when `pathname` is `/admin/overview`/`/admin/trips`/`/admin/customers`; does not render on `/admin/staff`/`/admin/reports` or any staff/customer route. Each page test: a `q` matching one fixture booking's customer name returns only that booking; a `q` matching nothing returns an empty list, not an error; an empty `q` returns everything (Review Focus).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:unit`
Expected: FAIL on the new assertions.

- [ ] **Step 3: Add the search box to `src/components/portal-shell.tsx`**

Render `<div className="hidden md:flex items-center bg-slate-100 px-3.5 py-2 rounded-xl w-60"><Icon name="search" className="w-4 h-4 text-slate-400 mr-2" /><input ... /></div>` only when `pathname` is in the allowlist. On change, update the URL's `q` param on the current path (via `useRouter`/`useSearchParams` from `next/navigation`), preserving any existing `status` param on the Trips route.

- [ ] **Step 4: Add the `q`-based `OR` filter to all three pages' Prisma queries**

Trim `searchParams.q` before checking it's non-empty; combine with Trips' existing `status` filter via Prisma `AND` when both are present.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm run test:unit`
Expected: PASS

- [ ] **Step 6: Commit**

---

### Task 12: Seed data — populate demo accounts' `avatarUrl` (nice-to-have)

**Files:**
- Modify: `prisma/seed.ts`

**Interfaces:**
- None new — this only sets an existing field on already-seeded rows.

- [ ] **Step 1: For each of the demo accounts the seed script creates or finds (the 3 baseline + 2 extra demo staff from the previous plan), set `avatarUrl` to a `pravatar.cc` URL if it's currently null**

Use `prisma.user.updateMany({ where: { email, avatarUrl: null }, data: { avatarUrl: "https://i.pravatar.cc/100?u=<email>" } })` (or equivalent) so re-running the seed script never overwrites an `avatarUrl` a real deployment's admin might have since set — only fills it in when still null.

- [ ] **Step 2: Run the seed script twice against a real database and confirm idempotency**

Run: `SEED_DEMO_ACCOUNTS=true npx prisma db seed` (twice) — second run must not change any row (same approach the previous plan's Task 10 used to verify idempotency: compare row state before/after the second run).

- [ ] **Step 3: Run `npm run test:unit` to confirm no test file was touched/broken**

- [ ] **Step 4: Commit**
