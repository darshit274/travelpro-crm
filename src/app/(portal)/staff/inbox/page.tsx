import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth/session";
import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";
import { PortalEmptyState } from "@/components/shared/empty-state";

/**
 * Staff portal "Customer Inbox" page — a contact card per customer this
 * staff member manages a booking for, with the trip it's about. There's
 * no in-app messaging built anywhere in this project yet (the `Message`
 * model exists in the schema but no portal, admin included, has a UI for
 * it), so — mirroring the customer portal's "My Trip Manager" page, which
 * made the same call for the reverse direction — this is real contact
 * data (email/phone), not a chat thread.
 */
export default async function Page(): Promise<JSX.Element> {
  const userId = await getSessionUserId();

  const bookings = userId
    ? await prisma.booking.findMany({
        where: { managerId: userId },
        include: { customer: true },
        orderBy: { customer: { name: "asc" } },
      })
    : [];

  if (bookings.length === 0) {
    return (
      <PortalEmptyState
        icon="message-square"
        title="No customers assigned yet"
        message="Once you're assigned as a booking's manager, that customer's contact details will show up here."
      />
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {bookings.map((booking) => (
        <div
          key={booking.id}
          className="flex items-center gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <Avatar
            name={booking.customer.name}
            avatarUrl={booking.customer.avatarUrl}
            sizeClassName="h-11 w-11"
          />
          <div className="min-w-0">
            <p className="truncate font-bold text-slate-900">
              {booking.customer.name}
            </p>
            <p className="truncate text-xs text-slate-500">
              {booking.destination} · {booking.packageName}
            </p>
            <a
              href={`mailto:${booking.customer.email}`}
              className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-sky-600 hover:text-sky-700"
            >
              <Icon name="mail" className="h-3.5 w-3.5" />
              {booking.customer.email}
            </a>
            {booking.customer.phone ? (
              <a
                href={`tel:${booking.customer.phone}`}
                className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-sky-600 hover:text-sky-700"
              >
                <Icon name="phone" className="h-3.5 w-3.5" />
                {booking.customer.phone}
              </a>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
