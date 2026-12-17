import { prisma } from "@/lib/prisma";
import { CustomersPageClient } from "@/components/admin/customers-page-client";
import { toBookingRowData } from "@/lib/admin/booking-rows";
import type { BookingRowData } from "@/components/admin/booking-table";

/**
 * Admin "Customers & Bookings" page (async Server Component). Queries all
 * bookings the same way Task 6's "All Ongoing Trips" page does (no status
 * filter), plus the staff list for the `managers` prop, then hands plain
 * data off to `CustomersPageClient` — a Client Component — rather than
 * calling `AdminPageClient` directly here: `AdminPageClient`'s
 * `renderBookings` prop takes a function, and a Server Component can never
 * pass a function as a prop to a Client Component (it can't be serialized
 * across that boundary). `CustomersPageClient` builds that function itself,
 * swapping in a grid of `CustomerBookingCard`s (matching the prototype's
 * `renderAdminCustomers` layout) in place of the default `BookingTable`.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: { q?: string };
}): Promise<JSX.Element> {
  const q = searchParams.q?.trim();
  const searchFilter = q
    ? {
        OR: [
          { customer: { name: { contains: q, mode: "insensitive" as const } } },
          { destination: { contains: q, mode: "insensitive" as const } },
          { bookingCode: { contains: q, mode: "insensitive" as const } },
        ],
      }
    : undefined;

  const [bookings, staff] = await Promise.all([
    prisma.booking.findMany({
      where: searchFilter,
      include: { customer: true, manager: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.findMany({ where: { role: "staff" } }),
  ]);

  const bookingRows: BookingRowData[] = bookings.map(toBookingRowData);
  const managers = staff.map((member) => ({ id: member.id, name: member.name }));

  return <CustomersPageClient bookings={bookingRows} managers={managers} />;
}
