import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { AdminPageClient } from "@/components/admin/admin-page-client";
import type { BookingRowData } from "@/components/admin/booking-table";
import { toBookingRowData } from "@/lib/admin/booking-rows";
import { bookingSearchFilter, parseSearchQuery } from "@/lib/admin/booking-search";

const TRIP_STATUS_FILTERS = ["Upcoming", "Boarding Soon", "In Progress"] as const;
type TripStatusFilter = (typeof TRIP_STATUS_FILTERS)[number];

function isTripStatusFilter(value: unknown): value is TripStatusFilter {
  return (
    typeof value === "string" &&
    (TRIP_STATUS_FILTERS as readonly string[]).includes(value)
  );
}

/**
 * Admin "All Ongoing Trips" page (async Server Component). Filters bookings
 * by `tripStatus` via a `?status=` search param, rendered as plain
 * server-rendered filter chip links (no client state needed for the filter
 * itself — the booking-detail/new-booking modals are the only part of this
 * page that need client state, and `AdminPageClient` already owns that).
 */
export default async function Page({
  searchParams,
}: {
  searchParams: { status?: string; q?: string | string[] };
}): Promise<JSX.Element> {
  const activeStatus = isTripStatusFilter(searchParams.status)
    ? searchParams.status
    : null;
  const q = parseSearchQuery(searchParams.q);

  // Preserve the current `q` param when building each status chip's href,
  // the same way the search box (which lives in `PortalShell`) already
  // preserves `status` when `q` changes — otherwise clicking a status chip
  // after searching would silently clear the search term.
  const chipQueryString = q ? `&q=${encodeURIComponent(q)}` : "";

  const statusFilter = activeStatus ? { tripStatus: activeStatus } : undefined;
  const searchFilter = q ? bookingSearchFilter(q) : undefined;
  const where =
    statusFilter && searchFilter
      ? { AND: [statusFilter, searchFilter] }
      : statusFilter ?? searchFilter;

  const [bookings, staff] = await Promise.all([
    prisma.booking.findMany({
      where,
      include: { customer: true, manager: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.findMany({ where: { role: "staff" } }),
  ]);

  const bookingRows: BookingRowData[] = bookings.map(toBookingRowData);
  const managers = staff.map((member) => ({ id: member.id, name: member.name }));

  return (
    <AdminPageClient
      bookings={bookingRows}
      managers={managers}
      newBookingButtonLabel="Add Trip Booking"
      headerExtra={
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/admin/trips${q ? `?q=${encodeURIComponent(q)}` : ""}`}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              activeStatus === null
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            All
          </Link>
          {TRIP_STATUS_FILTERS.map((filter) => (
            <Link
              key={filter}
              href={`/admin/trips?status=${encodeURIComponent(filter)}${chipQueryString}`}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                activeStatus === filter
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {filter}
            </Link>
          ))}
        </div>
      }
    />
  );
}
