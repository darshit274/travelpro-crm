import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { AdminPageClient } from "@/components/admin/admin-page-client";
import type { BookingRowData } from "@/components/admin/booking-table";

const TRIP_STATUS_FILTERS = ["Upcoming", "Boarding Soon", "In Progress"] as const;
type TripStatusFilter = (typeof TRIP_STATUS_FILTERS)[number];

function isTripStatusFilter(value: unknown): value is TripStatusFilter {
  return (
    typeof value === "string" &&
    (TRIP_STATUS_FILTERS as readonly string[]).includes(value)
  );
}

const dateRangeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

function formatDateRange(startDate: Date, endDate: Date): string {
  return `${dateRangeFormatter.format(startDate)} - ${dateRangeFormatter.format(endDate)}`;
}

type BookingWithRelations = {
  id: string;
  bookingCode: string;
  destination: string;
  packageName: string;
  startDate: Date;
  endDate: Date;
  tripStatus: string;
  paymentStatus: string;
  customer: { name: string; accountStatus: string };
  manager: { name: string } | null;
};

function toBookingRowData(booking: BookingWithRelations): BookingRowData {
  return {
    id: booking.id,
    bookingCode: booking.bookingCode,
    customerName: booking.customer.name,
    destination: booking.destination,
    packageName: booking.packageName,
    dates: formatDateRange(booking.startDate, booking.endDate),
    managerName: booking.manager?.name ?? "Unassigned",
    tripStatus: booking.tripStatus,
    paymentStatus: booking.paymentStatus,
    pendingAccountSetup: booking.customer.accountStatus === "invited",
  };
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
  searchParams: { status?: string };
}): Promise<JSX.Element> {
  const activeStatus = isTripStatusFilter(searchParams.status)
    ? searchParams.status
    : null;

  const [bookings, staff] = await Promise.all([
    prisma.booking.findMany({
      where: activeStatus ? { tripStatus: activeStatus } : undefined,
      include: { customer: true, manager: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.findMany({ where: { role: "staff" } }),
  ]);

  const bookingRows: BookingRowData[] = bookings.map(toBookingRowData);
  const managers = staff.map((member) => ({ id: member.id, name: member.name }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Link
          href="/admin/trips"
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
            href={`/admin/trips?status=${encodeURIComponent(filter)}`}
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

      <AdminPageClient
        bookings={bookingRows}
        managers={managers}
        newBookingButtonLabel="Add Trip Booking"
      />
    </div>
  );
}
