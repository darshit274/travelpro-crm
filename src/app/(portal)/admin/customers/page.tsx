import { prisma } from "@/lib/prisma";
import { CustomersPageClient } from "@/components/admin/customers-page-client";
import { accountSearchFilter, parseSearchQuery } from "@/lib/admin/booking-search";

/**
 * Admin "Customers & Bookings" page (async Server Component). Queries
 * `prisma.user` directly — one row per customer account, not one row per
 * booking — plus the staff list for `NewBookingModal`'s `managers` prop
 * (via `CustomersPageClient`/`AdminPageClient`'s shared "New Booking" flow).
 * Hands plain data off to `CustomersPageClient`, a Client Component, since
 * a Server Component can't pass functions as props across that boundary.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: { q?: string | string[] };
}): Promise<JSX.Element> {
  const q = parseSearchQuery(searchParams.q);

  const [customers, staff] = await Promise.all([
    prisma.user.findMany({
      where: { role: "customer", ...(q ? accountSearchFilter(q) : {}) },
      include: {
        _count: { select: { bookingsAsCustomer: { where: { deletedAt: null } } } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({ where: { role: "staff" } }),
  ]);

  const customerRows = customers.map((customer) => ({
    id: customer.id,
    name: customer.name,
    email: customer.email,
    avatarUrl: customer.avatarUrl,
    accountStatus: customer.accountStatus,
    bookingCount: customer._count.bookingsAsCustomer,
  }));
  const managers = staff.map((member) => ({ id: member.id, name: member.name }));

  return <CustomersPageClient customers={customerRows} managers={managers} q={q} />;
}
