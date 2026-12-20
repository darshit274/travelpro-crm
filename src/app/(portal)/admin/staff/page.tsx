import { prisma } from "@/lib/prisma";
import { StaffPageClient } from "@/components/admin/staff-page-client";
import { InviteStaffForm } from "@/components/admin/invite-staff-form";
import { accountSearchFilter, parseSearchQuery } from "@/lib/admin/booking-search";

/**
 * Admin "Trip Managers (Staff)" page (async Server Component). Unlike
 * Tasks 6/7, this page does NOT use `AdminPageClient` — there is no
 * booking-detail/new-booking modal here. Queries all staff plus each
 * one's assigned bookings (via `Booking.managerId`) and hands the mapped
 * data to `StaffPageClient`, which owns the `StaffCard` grid plus the
 * edit/delete modal and confirm-dialog state. `InviteStaffForm` stays
 * here, rendered directly by this Server Component.
 */
export default async function Page({
  searchParams = {},
}: {
  searchParams?: { q?: string | string[] };
} = {}): Promise<JSX.Element> {
  const q = parseSearchQuery(searchParams.q);

  const staff = await prisma.user.findMany({
    where: { role: "staff", ...(q ? accountSearchFilter(q) : {}) },
    include: {
      bookingsAsManager: {
        where: { deletedAt: null },
        select: { id: true, bookingCode: true, destination: true, customer: { select: { name: true } } },
      },
    },
    orderBy: { name: "asc" },
  });

  const assignedBookingsByStaffId = Object.fromEntries(
    staff.map((member) => [
      member.id,
      member.bookingsAsManager.map((booking) => ({
        id: booking.id,
        bookingCode: booking.bookingCode,
        customerName: booking.customer.name,
        destination: booking.destination,
      })),
    ])
  );

  return (
    <div className="p-6 space-y-6">
      <InviteStaffForm />
      <StaffPageClient
        staff={staff.map((member) => ({
          id: member.id,
          name: member.name,
          region: member.region,
          status: member.status,
          rating: member.rating,
          capacity: member.capacity,
          avatarUrl: member.avatarUrl,
        }))}
        assignedBookingsByStaffId={assignedBookingsByStaffId}
      />
    </div>
  );
}
