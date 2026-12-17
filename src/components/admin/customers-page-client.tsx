"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { branding } from "@/config/branding";
import { Icon } from "@/components/shared/icon";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { deleteUser } from "@/app/(portal)/admin/user-actions";
import { CustomerRow } from "./customer-row";
import { NewBookingModal } from "./new-booking-modal";
import { BookingDetailModal } from "./booking-detail-modal";
import { CustomerProfileModal } from "./customer-profile-modal";
import { EditCustomerModal } from "./edit-customer-modal";

export interface CustomerRowData {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  accountStatus: "invited" | "active";
  bookingCount: number;
}

/**
 * Client wrapper for the admin "Customers & Bookings" page. Unlike before
 * (when this just forwarded a `renderBookings` card-grid function to
 * `AdminPageClient`), this now owns its own state directly: the page shows
 * one `CustomerRow` per customer account, not one row per booking, so
 * `AdminPageClient`'s booking-table-centric state doesn't fit. Mirrors
 * `AdminPageClient`'s own state shape (`newBookingOpen`/`selectedBookingId`)
 * plus customer-specific `viewingCustomerId`/`editingCustomerId`/
 * `deletingCustomerId` for `CustomerProfileModal`/`EditCustomerModal`/the
 * delete `ConfirmDialog`. `BookingDetailModal` is still rendered here so
 * that clicking a booking inside `CustomerProfileModal` can open it.
 */
export function CustomersPageClient(props: {
  customers: CustomerRowData[];
  managers: Array<{ id: string; name: string }>;
  q?: string;
}): JSX.Element {
  const { customers, managers, q } = props;
  const router = useRouter();

  const [newBookingOpen, setNewBookingOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
    null
  );
  const [viewingCustomerId, setViewingCustomerId] = useState<string | null>(
    null
  );
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(
    null
  );
  const [deletingCustomerId, setDeletingCustomerId] = useState<string | null>(
    null
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const deletingCustomer = customers.find(
    (customer) => customer.id === deletingCustomerId
  );

  async function handleConfirmDelete() {
    if (!deletingCustomerId) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      const result = await deleteUser(deletingCustomerId);
      if ("error" in result) {
        setDeleteError(result.error);
        return;
      }
      setDeletingCustomerId(null);
      router.refresh();
    } catch {
      setDeleteError("Something went wrong. Try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div />
          <button
            type="button"
            onClick={() => setNewBookingOpen(true)}
            className="px-3.5 py-2 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center gap-1.5 hover:brightness-90"
            style={{ backgroundColor: branding.primaryColor }}
          >
            <Icon name="plus" className="w-3.5 h-3.5" />
            New Customer Booking
          </button>
        </div>
        {customers.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            {q ? "No customers match your search." : "No customers yet."}
          </div>
        ) : (
          <div className="grid gap-3 p-5">
            {customers.map((customer) => (
              <CustomerRow
                key={customer.id}
                customer={customer}
                onView={() => setViewingCustomerId(customer.id)}
                onEdit={() => setEditingCustomerId(customer.id)}
                onDelete={() => setDeletingCustomerId(customer.id)}
              />
            ))}
          </div>
        )}
      </div>

      <NewBookingModal
        open={newBookingOpen}
        onClose={() => setNewBookingOpen(false)}
        managers={managers}
        onCreated={() => {
          router.refresh();
        }}
      />
      <CustomerProfileModal
        customerId={viewingCustomerId}
        onClose={() => setViewingCustomerId(null)}
        onSelectBooking={setSelectedBookingId}
      />
      {/* Rendered after CustomerProfileModal: both are `fixed inset-0 z-50`
          overlays, and clicking a booking row inside CustomerProfileModal
          opens this modal while CustomerProfileModal stays mounted too — at
          equal z-index, later-in-DOM wins, so this must come second to
          paint on top and receive clicks. */}
      <BookingDetailModal
        bookingId={selectedBookingId}
        onClose={() => setSelectedBookingId(null)}
        managers={managers}
      />
      <EditCustomerModal
        customerId={editingCustomerId}
        onClose={() => setEditingCustomerId(null)}
        onUpdated={() => router.refresh()}
      />
      <ConfirmDialog
        open={deletingCustomerId !== null}
        title="Delete Customer?"
        message={`This permanently deletes this customer's account, along with the ${deletingCustomer?.bookingCount ?? 0} booking${(deletingCustomer?.bookingCount ?? 0) === 1 ? "" : "s"} tied to it. This cannot be undone.`}
        isSubmitting={isDeleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeletingCustomerId(null);
          setDeleteError(null);
        }}
      />
    </div>
  );
}
