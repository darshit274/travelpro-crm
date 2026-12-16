import { prisma } from "@/lib/prisma";
import { AdminPageClient } from "@/components/admin/admin-page-client";
import { CustomerBookingCard } from "@/components/admin/customer-booking-card";
import type { BookingRowData } from "@/components/admin/booking-table";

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
 * Admin "Customers & Bookings" page (async Server Component). Queries all
 * bookings the same way Task 6's "All Ongoing Trips" page does (no status
 * filter), plus the staff list for the `managers` prop. `AdminPageClient`
 * supplies the "New Customer Booking" button/modal and its shared
 * `BookingDetailModal`; this page swaps in a grid of `CustomerBookingCard`s
 * (matching the prototype's `renderAdminCustomers` layout) in place of the
 * default `BookingTable` via `renderBookings`, wiring each card's `onOpen`
 * to the same `onSelectBooking` handler a table row click would use.
 */
export default async function Page(): Promise<JSX.Element> {
  const [bookings, staff] = await Promise.all([
    prisma.booking.findMany({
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
      newBookingButtonLabel="New Customer Booking"
      renderBookings={(rows, onSelectBooking) =>
        rows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No customer bookings yet.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 p-5">
            {rows.map((booking) => (
              <CustomerBookingCard
                key={booking.id}
                booking={booking}
                onOpen={() => onSelectBooking(booking.id)}
              />
            ))}
          </div>
        )
      }
    />
  );
}
