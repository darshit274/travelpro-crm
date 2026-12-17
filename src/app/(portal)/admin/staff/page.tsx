import { prisma } from "@/lib/prisma";
import { StaffCard } from "@/components/admin/staff-card";
import { InviteStaffForm } from "@/components/admin/invite-staff-form";

/**
 * Admin "Trip Managers (Staff)" page (async Server Component). Unlike
 * Tasks 6/7, this page does NOT use `AdminPageClient` — there is no
 * booking-detail/new-booking modal here. Queries all staff plus each
 * one's assigned bookings (via `Booking.managerId`), renders one
 * `StaffCard` per staff member (matching the prototype's
 * `renderAdminStaff` layout) plus the `InviteStaffForm`.
 */
export default async function Page(): Promise<JSX.Element> {
  const staff = await prisma.user.findMany({
    where: { role: "staff" },
    include: {
      bookingsAsManager: {
        select: { id: true, bookingCode: true, destination: true, customer: { select: { name: true } } },
      },
    },
    orderBy: { name: "asc" },
  });

  return (
    <div className="p-6 space-y-6">
      <InviteStaffForm />
      {staff.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-400">
          No trip managers yet.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-2 gap-5">
          {staff.map((member) => (
            <StaffCard
              key={member.id}
              staff={{
                id: member.id,
                name: member.name,
                region: member.region,
                status: member.status,
                rating: member.rating,
                capacity: member.capacity,
                avatarUrl: member.avatarUrl,
              }}
              assignedBookings={member.bookingsAsManager.map((booking) => ({
                id: booking.id,
                bookingCode: booking.bookingCode,
                customerName: booking.customer.name,
                destination: booking.destination,
              }))}
            />
          ))}
        </div>
      )}
    </div>
  );
}
