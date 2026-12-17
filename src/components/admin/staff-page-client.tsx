"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { deleteUser } from "@/app/(portal)/admin/user-actions";
import { StaffCard } from "./staff-card";
import { EditStaffModal } from "./edit-staff-modal";

/**
 * Client wrapper for the admin "Trip Managers (Staff)" page. Owns the
 * `editingStaffId`/`deletingStaffId` state (mirroring `AdminPageClient`'s
 * pattern) and renders the grid of `StaffCard`s plus the single
 * `EditStaffModal`/`ConfirmDialog` instances they share — replacing
 * `staff/page.tsx`'s previous direct `.map()` of `StaffCard`.
 *
 * `InviteStaffForm` is NOT rendered here — it stays directly on the
 * `staff/page.tsx` Server Component, unaffected by this wrapper.
 */
export function StaffPageClient(props: {
  staff: Array<{
    id: string;
    name: string;
    region: string | null;
    status: string | null;
    rating: number | null;
    capacity: number | null;
    avatarUrl: string | null;
  }>;
  assignedBookingsByStaffId: Record<
    string,
    Array<{
      id: string;
      bookingCode: string;
      customerName: string;
      destination: string;
    }>
  >;
}): JSX.Element {
  const { staff, assignedBookingsByStaffId } = props;
  const router = useRouter();
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [deletingStaffId, setDeletingStaffId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleConfirmDelete() {
    if (!deletingStaffId) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      const result = await deleteUser(deletingStaffId);
      if ("error" in result) {
        setDeleteError(result.error);
        return;
      }
      setDeletingStaffId(null);
      router.refresh();
    } catch {
      setDeleteError("Something went wrong. Try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      {staff.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-400">
          No trip managers yet.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-2 gap-5">
          {staff.map((member) => (
            <StaffCard
              key={member.id}
              staff={member}
              assignedBookings={assignedBookingsByStaffId[member.id] ?? []}
              onEdit={() => setEditingStaffId(member.id)}
              onDelete={() => setDeletingStaffId(member.id)}
            />
          ))}
        </div>
      )}

      <EditStaffModal
        staffId={editingStaffId}
        onClose={() => setEditingStaffId(null)}
        onUpdated={() => router.refresh()}
      />
      <ConfirmDialog
        open={deletingStaffId !== null}
        title="Delete Staff Member?"
        message="This permanently deletes this staff member's account. Any other trips they manage will be unassigned, not deleted. This cannot be undone."
        isSubmitting={isDeleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeletingStaffId(null);
          setDeleteError(null);
        }}
      />
    </>
  );
}
