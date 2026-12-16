"use client";

import { AdminPageClient } from "@/components/admin/admin-page-client";
import { CustomerBookingCard } from "@/components/admin/customer-booking-card";
import type { BookingRowData } from "@/components/admin/booking-table";

/**
 * Client wrapper for the admin "Customers & Bookings" page. Exists solely so
 * that the `renderBookings` function handed to `AdminPageClient` is created
 * inside a Client Component rather than in `customers/page.tsx` (an async
 * Server Component): React Server Components cannot serialize a plain
 * function across the server→client boundary, so a Server Component must
 * never pass one as a prop. `customers/page.tsx` does all the Prisma
 * querying and just forwards plain data (`bookings`/`managers`) here.
 */
export function CustomersPageClient(props: {
  bookings: BookingRowData[];
  managers: Array<{ id: string; name: string }>;
}): JSX.Element {
  const { bookings, managers } = props;

  return (
    <AdminPageClient
      bookings={bookings}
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
