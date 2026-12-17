"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { branding } from "@/config/branding";
import { Icon } from "@/components/shared/icon";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { deleteBooking } from "@/app/(portal)/admin/actions";
import { BookingTable, type BookingRowData } from "./booking-table";
import { NewBookingModal } from "./new-booking-modal";
import { BookingDetailModal } from "./booking-detail-modal";
import { EditBookingModal } from "./edit-booking-modal";

/**
 * Shared client wrapper for every admin page that lists bookings
 * (Overview, All Ongoing Trips, Customers & Bookings). Owns the
 * `selectedBookingId`/`newBookingOpen` state the booking-detail/new-booking
 * modals need, and wires them to a "New Booking" button and `BookingTable`,
 * so that wiring isn't duplicated per page. Intentionally generic — it
 * knows nothing about any one page's layout; `children` is where a page
 * puts its own extra content (e.g. the Overview page's `ManagerWorkload`
 * widget).
 *
 * The booking-list presentation itself is swappable via `renderBookings`:
 * when omitted (Overview, Trips), the default `<BookingTable>` renders
 * exactly as before. When provided (Customers & Bookings' card grid), it's
 * called with the same `bookings` array and the same internal
 * `onSelectBooking` handler `BookingTable` would otherwise receive, so a
 * page can swap in its own list markup while still sharing this
 * component's single `BookingDetailModal`/`NewBookingModal` instances.
 *
 * `headerExtra` lets a page render extra content (e.g. filter chips) to the
 * left of the "New Booking" button, inside the same header row. When
 * omitted, the row renders exactly as before (button right-aligned, via
 * `justify-between` against an empty spacer div).
 */
export function AdminPageClient(props: {
  bookings: BookingRowData[];
  managers: Array<{ id: string; name: string }>;
  newBookingButtonLabel?: string;
  headerExtra?: React.ReactNode;
  renderBookings?: (
    bookings: BookingRowData[],
    onSelectBooking: (bookingId: string) => void
  ) => React.ReactNode;
  children?: React.ReactNode;
}): JSX.Element {
  const {
    bookings,
    managers,
    newBookingButtonLabel = "New Booking",
    headerExtra,
    renderBookings,
    children,
  } = props;
  const router = useRouter();
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
    null
  );
  const [newBookingOpen, setNewBookingOpen] = useState(false);
  const [editingBookingId, setEditingBookingId] = useState<string | null>(
    null
  );
  const [deletingBookingId, setDeletingBookingId] = useState<string | null>(
    null
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleConfirmDelete() {
    if (!deletingBookingId) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      const result = await deleteBooking(deletingBookingId);
      if ("error" in result) {
        setDeleteError(result.error);
        return;
      }
      setDeletingBookingId(null);
      router.refresh();
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          {headerExtra ?? <div />}
          <button
            type="button"
            onClick={() => setNewBookingOpen(true)}
            className="px-3.5 py-2 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center gap-1.5 hover:brightness-90"
            style={{ backgroundColor: branding.primaryColor }}
          >
            <Icon name="plus" className="w-3.5 h-3.5" />
            {newBookingButtonLabel}
          </button>
        </div>
        {renderBookings ? (
          renderBookings(bookings, setSelectedBookingId)
        ) : (
          <BookingTable
            bookings={bookings}
            onSelectBooking={setSelectedBookingId}
            onEditBooking={setEditingBookingId}
            onDeleteBooking={setDeletingBookingId}
          />
        )}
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
      <EditBookingModal
        bookingId={editingBookingId}
        onClose={() => setEditingBookingId(null)}
        managers={managers}
        onUpdated={() => router.refresh()}
      />
      <ConfirmDialog
        open={deletingBookingId !== null}
        title="Delete Trip?"
        message="This permanently deletes this trip, including its itinerary, documents, and payments. This cannot be undone."
        isSubmitting={isDeleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeletingBookingId(null);
          setDeleteError(null);
        }}
      />
    </div>
  );
}
