"use client";

import { useState } from "react";
import { CustomerBookingCard } from "./customer-booking-card";
import { BookingDetailModal } from "./booking-detail-modal";
import type { BookingRowData } from "./booking-table";

/**
 * Client-side grid of `CustomerBookingCard`s for the admin Customers &
 * Bookings page. `AdminPageClient` (Task 5) owns the "New Customer
 * Booking" button/modal and its own table + `BookingDetailModal` instance,
 * but it has no prop to swap its table for a card grid, and it is shared
 * with the Overview/Trips pages so it isn't modified here. This component
 * fills that gap: it owns the `selectedBookingId` state for the grid and
 * mounts its own `BookingDetailModal` instance (the same shared component
 * `AdminPageClient` uses) so clicking a card's "Open Profile" opens a
 * booking's detail the same way clicking a table row does elsewhere.
 */
export function CustomerBookingGrid(props: {
  bookings: BookingRowData[];
  managers: Array<{ id: string; name: string }>;
}): JSX.Element {
  const { bookings, managers } = props;
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
    null
  );

  return (
    <div>
      {bookings.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-400">
          No customer bookings yet.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {bookings.map((booking) => (
            <CustomerBookingCard
              key={booking.id}
              booking={booking}
              onOpen={() => setSelectedBookingId(booking.id)}
            />
          ))}
        </div>
      )}

      <BookingDetailModal
        bookingId={selectedBookingId}
        onClose={() => setSelectedBookingId(null)}
        managers={managers}
      />
    </div>
  );
}
