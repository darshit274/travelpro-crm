"use client";

import { useState } from "react";
import { Icon } from "@/components/shared/icon";

type Role = "admin" | "staff" | "customer";

const SHOWCASE: Record<
  Role,
  {
    label: string;
    badge: string;
    title: string;
    desc: string;
    bullets: string[];
    statLabel: string;
    statValue: string;
  }
> = {
  admin: {
    label: "Admin Portal",
    badge: "Admin Control Center",
    title: "Full Visibility Over Bookings, Revenue & Staff Workload",
    desc: "Oversee every ongoing journey worldwide, create new bookings, monitor team capacity, and reassign Trip Managers in real time.",
    bullets: [
      "Live global trips & progress tracker",
      "Staff capacity & performance analytics",
      "One-click manager reassignment",
    ],
    statLabel: "Monthly Booking Volume",
    statValue: "$148,200",
  },
  staff: {
    label: "Staff / Trip Manager Portal",
    badge: "Staff / Concierge Portal",
    title: "Daily Operational Checkpoints & Direct Traveler Chat",
    desc: "Travel agents see only their assigned customers, daily airport pickup checklists, voucher uploads, and instant traveler messages.",
    bullets: [
      "Today's pickup & check-in checklist",
      "Direct traveler inbox synced to bookings",
      "One-click ticket & voucher sharing",
    ],
    statLabel: "On-Time Checkpoint Rate",
    statValue: "98.6%",
  },
  customer: {
    label: "Customer Portal",
    badge: "Traveler Experience",
    title: "A Stress-Free Itinerary & 24/7 Concierge in Their Pocket",
    desc: "Travelers log in to see what is happening today, download boarding passes & hotel vouchers, and chat directly with their assigned Trip Manager.",
    bullets: [
      "Interactive day-by-day trip schedule",
      "Boarding passes & hotel voucher wallet",
      "Direct contact with assigned manager",
    ],
    statLabel: "Traveler Satisfaction",
    statValue: "4.9 / 5.0 ★",
  },
};

const ROLES: Role[] = ["admin", "staff", "customer"];

/**
 * Interactive tab switcher for the landing page's "one platform, three
 * portals" section. Mirrors `landing_page.html`'s `switchShowcase`
 * JS, as a real React client component instead of innerHTML templating.
 */
export function PortalShowcase(): JSX.Element {
  const [role, setRole] = useState<Role>("admin");
  const data = SHOWCASE[role];

  return (
    <div>
      <div className="mb-8 flex justify-center gap-2">
        {ROLES.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRole(r)}
            className={
              r === role
                ? "rounded-xl bg-sky-600 px-5 py-2.5 text-xs font-bold text-white shadow-md transition"
                : "rounded-xl bg-slate-100 px-5 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-200"
            }
          >
            {SHOWCASE[r].label}
          </button>
        ))}
      </div>

      <div className="mx-auto grid max-w-4xl items-center gap-8 rounded-3xl border border-slate-200 bg-slate-50 p-8 md:grid-cols-2">
        <div className="space-y-4">
          <span className="rounded-full bg-sky-100 px-3 py-1 text-[11px] font-bold text-sky-700">
            {data.badge}
          </span>
          <h3 className="text-2xl font-extrabold leading-snug text-slate-900">
            {data.title}
          </h3>
          <p className="text-sm leading-relaxed text-slate-600">{data.desc}</p>
          <ul className="space-y-2 pt-1">
            {data.bullets.map((bullet) => (
              <li
                key={bullet}
                className="flex items-center gap-2 text-xs font-semibold text-slate-700"
              >
                <Icon name="check-circle-2" className="h-4 w-4 text-emerald-500" />
                {bullet}
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-400">
                {data.statLabel}
              </p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900">
                {data.statValue}
              </p>
            </div>
            <div className="rounded-2xl bg-sky-50 p-3 text-sky-600">
              <Icon name="trending-up" className="h-6 w-6" />
            </div>
          </div>
          <a
            href="/login"
            className="block w-full rounded-xl bg-slate-900 py-3 text-center text-xs font-bold text-white transition hover:bg-slate-800"
          >
            Login as {data.label.split(" ")[0]} →
          </a>
        </div>
      </div>
    </div>
  );
}
