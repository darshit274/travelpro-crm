import Link from "next/link";
import { Icon } from "@/components/shared/icon";
import { PortalShowcase } from "@/components/marketing/portal-showcase";
import { branding } from "@/config/branding";

/**
 * Public marketing landing page at `/`. Rebuilt from the static
 * `landing_page.html` mockup into real Next.js markup: Tailwind classes
 * instead of the CDN script, `Icon`/lucide-react instead of the
 * `data-lucide` + unpkg script, and real `<Link>`s to `/login` and
 * `/register` instead of the mockup's fake alert()-driven auth modal.
 *
 * `/` has no middleware guard (see `src/middleware.ts`'s matcher), so this
 * renders the same for signed-in and signed-out visitors — a marketing
 * page, not a portal route.
 */
export default function LandingPage(): JSX.Element {
  return (
    <div className="bg-slate-50 text-slate-900">
      {/* ==================== NAVBAR ==================== */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="group flex items-center gap-2.5">
            <div className="rounded-xl bg-gradient-to-br from-sky-600 to-teal-500 p-2 text-white shadow-md shadow-sky-600/20 transition group-hover:scale-105">
              <Icon name="compass" className="h-5 w-5" />
            </div>
            <span className="text-lg font-extrabold tracking-tight text-slate-900">
              {branding.appName} <span className="text-sky-600">CRM</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-8 text-xs font-bold text-slate-600 md:flex">
            <a href="#features" className="transition hover:text-sky-600">
              Features
            </a>
            <a href="#portals" className="transition hover:text-sky-600">
              3-Portal Experience
            </a>
            <a href="#workflow" className="transition hover:text-sky-600">
              How It Works
            </a>
            <a href="#pricing" className="transition hover:text-sky-600">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-sky-50 hover:text-sky-700"
            >
              Login
            </Link>
            <Link
              href="/register"
              className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-sky-600/25 transition hover:bg-sky-700 sm:px-5"
            >
              <span>Register</span>
              <Icon name="arrow-right" className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* ==================== HERO ==================== */}
      <section className="relative overflow-hidden pb-20 pt-14 lg:pb-28 lg:pt-20">
        <div
          aria-hidden
          className="absolute left-1/2 top-0 -z-10 h-[420px] w-[780px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-sky-200/40 via-teal-100/40 to-transparent blur-3xl"
        />
        <div
          aria-hidden
          className="absolute inset-0 -z-20"
          style={{
            backgroundImage: "radial-gradient(#cbd5e1 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />

        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-sm">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            <span>Built for Modern Travel Agencies &amp; Luxury Concierges</span>
          </div>

          <h1 className="mx-auto max-w-4xl text-4xl font-extrabold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
            Manage Every Booking, Schedule &amp;{" "}
            <span className="bg-gradient-to-r from-sky-600 to-teal-500 bg-clip-text text-transparent">
              Trip Manager
            </span>{" "}
            in One Flow.
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Stop juggling spreadsheets and WhatsApp groups. {branding.appName} CRM
            gives your <strong>Admins</strong> full operational visibility, your{" "}
            <strong>Staff</strong> live daily checkpoints, and your{" "}
            <strong>Customers</strong> a stress-free itinerary portal.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
            <Link
              href="/register"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-7 py-4 text-sm font-bold text-white shadow-xl shadow-slate-900/15 transition hover:bg-slate-800 sm:w-auto"
            >
              <span>Create a Free Customer Account</span>
              <Icon name="sparkles" className="h-4 w-4 text-sky-400" />
            </Link>
            <Link
              href="/login"
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-7 py-4 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-100 sm:w-auto"
            >
              <Icon name="log-in" className="h-4 w-4 text-sky-600" />
              <span>Login to Your Portal</span>
            </Link>
          </div>

          {/* Live dashboard preview mockup */}
          <div className="mx-auto mt-14 max-w-5xl overflow-hidden rounded-3xl border border-slate-200/90 bg-white text-left shadow-2xl shadow-sky-950/10">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-rose-400" />
                <span className="h-3 w-3 rounded-full bg-amber-400" />
                <span className="h-3 w-3 rounded-full bg-emerald-400" />
                <span className="ml-3 rounded-lg border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-400">
                  app.{branding.appName.toLowerCase()}crm.com/operations
                </span>
              </div>
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-600">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Live Sync
                Active
              </span>
            </div>

            <div className="grid gap-5 bg-slate-50/50 p-6 md:grid-cols-3">
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 md:col-span-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    Ongoing Customer Trips
                  </h3>
                  <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-700">
                    24 Active Now
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-100 text-sm font-bold text-sky-700">
                        SJ
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Sarah Jenkins{" "}
                          <span className="font-normal text-slate-400">
                            • Bali, Indonesia
                          </span>
                        </p>
                        <p className="text-[11px] font-semibold text-sky-600">
                          Day 3: Private Ubud Villa Transfer En Route
                        </p>
                      </div>
                    </div>
                    <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 sm:flex">
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-[9px] font-bold text-teal-700">
                        ER
                      </div>
                      <span className="text-[11px] font-bold text-slate-700">
                        Elena R.
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-sm font-bold text-amber-700">
                        MV
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Marcus Vance{" "}
                          <span className="font-normal text-slate-400">
                            • Swiss Alps
                          </span>
                        </p>
                        <p className="text-[11px] font-semibold text-amber-600">
                          Day 1: Zurich Airport Pickup in 40 mins
                        </p>
                      </div>
                    </div>
                    <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 sm:flex">
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[9px] font-bold text-slate-700">
                        DC
                      </div>
                      <span className="text-[11px] font-bold text-slate-700">
                        David C.
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-sky-600 to-teal-600 p-5 text-white shadow-lg">
                <div>
                  <span className="rounded-full bg-white/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">
                    Traveler View
                  </span>
                  <h4 className="mt-3 text-base font-extrabold">
                    Live Trip Schedule
                  </h4>
                  <div className="ml-2 mt-4 space-y-3 border-l-2 border-white/30 pl-4 text-xs">
                    <div>
                      <p className="text-[10px] font-bold text-sky-200">
                        COMPLETED
                      </p>
                      <p className="font-semibold">VIP Airport Arrival</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-emerald-300">
                        ACTIVE NOW • 14:00
                      </p>
                      <p className="font-bold">Hanging Gardens Check-in</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-sky-200">
                        TOMORROW
                      </p>
                      <p className="font-semibold">Nusa Penida Yacht Tour</p>
                    </div>
                  </div>
                </div>
                <div className="mt-5 flex items-center gap-2.5 border-t border-white/20 pt-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full border border-white bg-white/20 text-[10px] font-bold">
                    ER
                  </div>
                  <div className="text-[11px]">
                    <p className="font-bold">Managed by Elena</p>
                    <p className="text-sky-100">24/7 Concierge Online</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SOCIAL PROOF ==================== */}
      <section className="border-y border-slate-200/70 bg-white py-10">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6">
          <p className="mb-6 text-xs font-bold uppercase tracking-widest text-slate-400">
            Trusted by 450+ Tour Operators &amp; Destination Management Companies
          </p>
          <div className="flex flex-wrap items-center justify-center gap-8 text-lg font-extrabold text-slate-400 md:gap-14">
            <span className="flex items-center gap-2">
              <Icon name="globe" className="h-5 w-5 text-sky-600" /> HorizonEscapes
            </span>
            <span className="flex items-center gap-2">
              <Icon name="mountain" className="h-5 w-5 text-teal-600" /> AlpineLux
            </span>
            <span className="flex items-center gap-2">
              <Icon name="palmtree" className="h-5 w-5 text-sky-600" /> VelaVoyages
            </span>
            <span className="flex items-center gap-2">
              <Icon name="plane" className="h-5 w-5 text-teal-600" /> NomadiaGroup
            </span>
          </div>
        </div>
      </section>

      {/* ==================== FEATURES ==================== */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="mx-auto mb-14 max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-sky-600">
            Everything You Need
          </span>
          <h2 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl">
            Designed for Seamless Travel Operations
          </h2>
          <p className="mt-3 text-sm text-slate-600">
            Every tool your agency needs to book, coordinate, and delight
            travelers from inquiry to return flight.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-7 shadow-sm transition hover:border-sky-300 md:col-span-2">
            <div>
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
                <Icon name="calendar-clock" className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">
                Real-Time Ongoing Trip Schedules
              </h3>
              <p className="mt-2 max-w-xl text-sm text-slate-600">
                Track every traveler&apos;s live progress—airport pickups,
                hotel check-ins, train departures, and guided tours—with
                automatic status updates and delay alerts.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="rounded-xl bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                Live Day-by-Day Timeline
              </span>
              <span className="rounded-xl bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                Driver &amp; Guide Tracking
              </span>
              <span className="rounded-xl bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                Instant PDF Export
              </span>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm transition hover:border-sky-300">
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
              <Icon name="user-check" className="h-6 w-6" />
            </div>
            <h3 className="text-xl font-bold text-slate-900">
              Smart Manager Assignment
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Assign a dedicated Trip Manager to every booking. Monitor staff
              workload capacity and reassign trips in one click.
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm transition hover:border-sky-300">
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <Icon name="ticket" className="h-6 w-6" />
            </div>
            <h3 className="text-xl font-bold text-slate-900">
              Digital Travel Wallet
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Store boarding passes, hotel confirmations, and excursion
              vouchers directly inside the customer&apos;s portal.
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-3xl bg-slate-900 p-7 text-white shadow-lg md:col-span-2">
            <div>
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-sky-400">
                <Icon name="message-square-heart" className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-bold">
                Unified Concierge Inbox &amp; Customer Details
              </h3>
              <p className="mt-2 max-w-xl text-sm text-slate-300">
                Keep all customer preferences, passport details, dietary
                notes, payment history, and live chat conversations attached
                to the booking profile.
              </p>
            </div>
            <div className="mt-6">
              <Link
                href="/register"
                className="inline-block rounded-xl bg-sky-500 px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-sky-400"
              >
                Try Unified Inbox Free
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== 3-PORTAL SHOWCASE ==================== */}
      <section id="portals" className="border-y border-slate-200 bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-600">
              Role-Based Access
            </span>
            <h2 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl">
              One Platform, Three Dedicated Portals
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Switch tabs below to preview what Admins, Staff, and Customers
              see after logging in.
            </p>
          </div>

          <PortalShowcase />
        </div>
      </section>

      {/* ==================== HOW IT WORKS ==================== */}
      <section id="workflow" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="mx-auto mb-14 max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-sky-600">
            Simple Onboarding
          </span>
          <h2 className="mt-2 text-3xl font-extrabold text-slate-900">
            Go Live in Under 5 Minutes
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <div className="rounded-3xl border border-slate-200 bg-white p-7">
            <span className="text-3xl font-extrabold text-sky-200">01</span>
            <h3 className="mt-3 text-lg font-bold text-slate-900">
              Register Your Agency
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Create your admin workspace and invite your travel agents and
              trip managers in seconds.
            </p>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white p-7">
            <span className="text-3xl font-extrabold text-sky-200">02</span>
            <h3 className="mt-3 text-lg font-bold text-slate-900">
              Create Bookings &amp; Assign Staff
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Add customer details, upload flight/hotel vouchers, and assign
              a dedicated Trip Manager.
            </p>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white p-7">
            <span className="text-3xl font-extrabold text-sky-200">03</span>
            <h3 className="mt-3 text-lg font-bold text-slate-900">
              Delight Travelers Live
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Customers log into their branded portal to follow daily
              schedules and chat directly with their manager.
            </p>
          </div>
        </div>
      </section>

      {/* ==================== PRICING ==================== */}
      <section id="pricing" className="bg-slate-900 py-20 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
              Transparent Pricing
            </span>
            <h2 className="mt-2 text-3xl font-extrabold sm:text-4xl">
              Scale Your Travel Operations
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Start with a 14-day free trial. No credit card required.
            </p>
          </div>

          <div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-3xl border border-slate-700 bg-slate-800/70 p-7">
              <div>
                <h3 className="text-lg font-bold">Starter Agency</h3>
                <p className="mt-1 text-xs text-slate-400">
                  For boutique travel planners
                </p>
                <p className="mt-5 text-4xl font-extrabold">
                  $49<span className="text-sm font-normal text-slate-400">/mo</span>
                </p>
                <ul className="mt-6 space-y-3 text-xs text-slate-300">
                  <li className="flex items-center gap-2">
                    <Icon name="check" className="h-4 w-4 text-sky-400" /> Up to 3
                    Staff Logins
                  </li>
                  <li className="flex items-center gap-2">
                    <Icon name="check" className="h-4 w-4 text-sky-400" /> Unlimited
                    Customer Portals
                  </li>
                  <li className="flex items-center gap-2">
                    <Icon name="check" className="h-4 w-4 text-sky-400" /> Live
                    Itinerary Timelines
                  </li>
                </ul>
              </div>
              <Link
                href="/register"
                className="mt-8 block w-full rounded-xl bg-slate-700 py-3 text-center text-xs font-bold transition hover:bg-slate-600"
              >
                Register Free Trial
              </Link>
            </div>

            <div className="relative flex flex-col justify-between rounded-3xl bg-gradient-to-b from-sky-600 to-teal-600 p-7 shadow-2xl">
              <span className="absolute -top-3 right-6 rounded-full bg-slate-900 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                Most Popular
              </span>
              <div>
                <h3 className="text-lg font-bold">Growth DMC</h3>
                <p className="mt-1 text-xs text-sky-100">
                  For growing tour operators
                </p>
                <p className="mt-5 text-4xl font-extrabold">
                  $129<span className="text-sm font-normal text-sky-100">/mo</span>
                </p>
                <ul className="mt-6 space-y-3 text-xs text-white">
                  <li className="flex items-center gap-2">
                    <Icon name="check" className="h-4 w-4" /> Up to 15 Staff /
                    Concierges
                  </li>
                  <li className="flex items-center gap-2">
                    <Icon name="check" className="h-4 w-4" /> Live Staff-Customer
                    Chat
                  </li>
                  <li className="flex items-center gap-2">
                    <Icon name="check" className="h-4 w-4" /> Digital Ticket &amp;
                    Voucher Vault
                  </li>
                  <li className="flex items-center gap-2">
                    <Icon name="check" className="h-4 w-4" /> Revenue &amp;
                    Workload Analytics
                  </li>
                </ul>
              </div>
              <Link
                href="/register"
                className="mt-8 block w-full rounded-xl bg-white py-3 text-center text-xs font-bold text-sky-700 shadow-lg transition hover:bg-sky-50"
              >
                Get Started Now
              </Link>
            </div>

            <div className="flex flex-col justify-between rounded-3xl border border-slate-700 bg-slate-800/70 p-7">
              <div>
                <h3 className="text-lg font-bold">Enterprise</h3>
                <p className="mt-1 text-xs text-slate-400">
                  For global travel networks
                </p>
                <p className="mt-5 text-4xl font-extrabold">
                  $299<span className="text-sm font-normal text-slate-400">/mo</span>
                </p>
                <ul className="mt-6 space-y-3 text-xs text-slate-300">
                  <li className="flex items-center gap-2">
                    <Icon name="check" className="h-4 w-4 text-sky-400" /> Unlimited
                    Staff &amp; Branches
                  </li>
                  <li className="flex items-center gap-2">
                    <Icon name="check" className="h-4 w-4 text-sky-400" /> Custom
                    Domain &amp; White-Label
                  </li>
                  <li className="flex items-center gap-2">
                    <Icon name="check" className="h-4 w-4 text-sky-400" /> WhatsApp
                    &amp; API Integrations
                  </li>
                </ul>
              </div>
              <Link
                href="/register"
                className="mt-8 block w-full rounded-xl bg-slate-700 py-3 text-center text-xs font-bold transition hover:bg-slate-600"
              >
                Register Enterprise
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== FOOTER ==================== */}
      <footer className="border-t border-slate-800 bg-slate-950 py-12 text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:px-6 md:flex-row">
          <div className="flex items-center gap-2.5 font-bold text-white">
            <div className="rounded-lg bg-sky-600 p-1.5">
              <Icon name="compass" className="h-4 w-4" />
            </div>
            {branding.appName} CRM
          </div>
          <div className="flex flex-wrap justify-center gap-6 text-xs font-semibold">
            <a href="#features" className="transition hover:text-white">
              Features
            </a>
            <a href="#portals" className="transition hover:text-white">
              Portals
            </a>
            <a href="#pricing" className="transition hover:text-white">
              Pricing
            </a>
            <Link href="/login" className="transition hover:text-white">
              Login
            </Link>
            <Link href="/register" className="transition hover:text-white">
              Register
            </Link>
          </div>
          <p className="text-xs">© 2026 {branding.appName} Inc. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
