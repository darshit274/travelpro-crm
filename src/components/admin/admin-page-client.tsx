"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { branding } from "@/config/branding";
import { BookingTable, type BookingRowData } from "./booking-table";
import { NewBookingModal } from "./new-booking-modal";
import { BookingDetailModal } from "./booking-detail-modal";

/**
 * Shared client wrapper for every admin page that lists bookings
 * (Overview, All Ongoing Trips, Customers & Bookings). Owns the
 * `selectedBookingId`/`newBookingOpen` state the booking-detail/new-booking
 * modals need, and wires them to a "New Booking" button and `BookingTable`,
 * so that wiring isn't duplicated per page. Intentionally generic — it
 * knows nothing about any one page's layout; `children` is where a page
 * puts its own extra content (e.g. the Overview page's `ManagerWorkload`
 * widget).
 */
export function AdminPageClient(props: {
  bookings: BookingRowData[];
  managers: Array<{ id: string; name: string }>;
  newBookingButtonLabel?: string;
  children?: React.ReactNode;
}): JSX.Element {
  const {
    bookings,
    managers,
    newBookingButtonLabel = "New Booking",
    children,
  } = props;
  const router = useRouter();
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
    null
  );
  const [newBookingOpen, setNewBookingOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-end">
          <button
            type="button"
            onClick={() => setNewBookingOpen(true)}
            className="px-3.5 py-2 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center gap-1.5"
            style={{ backgroundColor: branding.primaryColor }}
          >
            {newBookingButtonLabel}
          </button>
        </div>
        <BookingTable bookings={bookings} onSelectBooking={setSelectedBookingId} />
      </div>

      {children}

      <NewBookingModal
        open={newBookingOpen}
        onClose={() => setNewBookingOpen(false)}
        managers={managers}
        onCreated={() => {
          router.refresh();
        }}
      />
      <BookingDetailModal
        bookingId={selectedBookingId}
        onClose={() => setSelectedBookingId(null)}
        managers={managers}
      />
    </div>
  );
}
