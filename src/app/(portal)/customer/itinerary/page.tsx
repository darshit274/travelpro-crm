import { prisma } from "@/lib/prisma";
import { getCustomerUserId } from "@/lib/customer/session";
import { tripStatusBadgeClassName } from "@/lib/trip-status";
import { CustomerEmptyState } from "@/components/customer/empty-state";
import { ItineraryTimeline } from "@/components/customer/itinerary-timeline";

/**
 * Customer portal "Daily Itinerary" page — every trip with at least one
 * itinerary item, each as its own card with the full day-by-day timeline
 * (unlike "My Active Trip", which only shows the single most relevant
 * booking). Ordered by start date so the nearest trip appears first.
 */
export default async function Page(): Promise<JSX.Element> {
  const userId = await getCustomerUserId();

  const bookings = userId
    ? await prisma.booking.findMany({
        where: { customerId: userId, itineraryItems: { some: {} } },
        include: { itineraryItems: { orderBy: { dayNumber: "asc" } } },
        orderBy: { startDate: "asc" },
      })
    : [];

  if (bookings.length === 0) {
    return (
      <CustomerEmptyState
        icon="calendar-days"
        title="No itinerary yet"
        message="Once your trip manager builds your day-by-day schedule, it will show up here."
      />
    );
  }

  return (
    <div className="space-y-6">
      {bookings.map((booking) => (
        <div
          key={booking.id}
          className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-extrabold text-slate-900">
              {booking.destination}
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tripStatusBadgeClassName(booking.tripStatus)}`}
            >
              {booking.tripStatus}
            </span>
          </div>
          <p className="mt-1 text-sm font-semibold text-slate-500">
            {booking.packageName}
          </p>
          <div className="mt-5">
            <ItineraryTimeline items={booking.itineraryItems} />
          </div>
        </div>
      ))}
    </div>
  );
}
