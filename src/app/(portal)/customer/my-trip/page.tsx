import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth/session";
import { pickActiveBooking } from "@/lib/customer/active-trip";
import { formatCurrency } from "@/lib/format";
import { tripStatusBadgeClassName } from "@/lib/trip-status";
import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";
import { PortalEmptyState } from "@/components/shared/empty-state";
import { ItineraryTimeline } from "@/components/customer/itinerary-timeline";

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatCheckpointTime(date: Date): string {
  const minutesUntil = Math.round((date.getTime() - Date.now()) / (60 * 1000));
  if (minutesUntil <= 0) return "now";
  if (minutesUntil < 60) return `in ${minutesUntil} min`;
  const hoursUntil = Math.round(minutesUntil / 60);
  return `in ${hoursUntil}h`;
}

/**
 * Customer portal "My Active Trip" page — the first real content this
 * portal has ever shown (every page here was a `PortalPlaceholder`
 * stub before). Picks the one booking worth surfacing via
 * `pickActiveBooking` (live trip > about to start > further-out upcoming)
 * and renders its summary, assigned manager, next pending checkpoint, and
 * full itinerary timeline, all read straight from Prisma.
 */
export default async function Page(): Promise<JSX.Element> {
  const userId = await getSessionUserId();

  const bookings = userId
    ? await prisma.booking.findMany({
        where: { customerId: userId },
        include: {
          manager: true,
          itineraryItems: { orderBy: { dayNumber: "asc" } },
          checkpoints: {
            where: { isCompleted: false },
            orderBy: { scheduledTime: "asc" },
            take: 1,
          },
          payments: { orderBy: { paidAt: "desc" } },
        },
      })
    : [];

  const active = pickActiveBooking(bookings);

  if (!active) {
    return (
      <PortalEmptyState
        icon="plane"
        title="No trips yet"
        message="Once your travel agent books a trip for you, it will show up here."
      />
    );
  }

  const nextCheckpoint = active.checkpoints[0] ?? null;

  return (
    <div className="space-y-6">
      {nextCheckpoint ? (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5">
          <Icon name="calendar-clock" className="h-5 w-5 text-amber-600" />
          <p className="text-sm font-semibold text-amber-800">
            {nextCheckpoint.taskDescription} — {formatCheckpointTime(nextCheckpoint.scheduledTime)}
          </p>
        </div>
      ) : null}

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold text-slate-900">
                {active.destination}
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tripStatusBadgeClassName(active.tripStatus)}`}
              >
                {active.tripStatus}
              </span>
            </div>
            <p className="mt-1 text-sm font-semibold text-slate-500">
              {active.packageName}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold text-slate-400">Total price</p>
            <p className="text-lg font-extrabold text-slate-900">
              {formatCurrency(active.totalPrice)}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-4">
          <div>
            <p className="text-xs font-semibold text-slate-400">Dates</p>
            <p className="mt-0.5 font-semibold text-slate-700">
              {formatDate(active.startDate)} – {formatDate(active.endDate)}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400">Guests</p>
            <p className="mt-0.5 font-semibold text-slate-700">{active.guests}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400">Payment</p>
            <p className="mt-0.5 font-semibold text-slate-700">
              {active.paymentStatus}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400">Booking code</p>
            <p className="mt-0.5 font-semibold text-slate-700">
              {active.bookingCode}
            </p>
          </div>
        </div>

        {active.payments.length > 0 ? (
          <div className="mt-5 border-t border-slate-100 pt-5">
            <p className="text-xs font-semibold text-slate-400">Payment History</p>
            <ul className="mt-2 space-y-1.5">
              {active.payments.map((payment) => (
                <li
                  key={payment.id}
                  className="flex items-center justify-between text-sm"
                >
                  <span className="font-semibold text-slate-700">
                    {payment.paidAt ? formatDate(payment.paidAt) : "—"}
                  </span>
                  <span className="font-bold text-emerald-700">
                    {formatCurrency(payment.amount)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {active.manager ? (
        <div className="flex items-center gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <Avatar
            name={active.manager.name}
            avatarUrl={active.manager.avatarUrl}
            sizeClassName="h-11 w-11"
          />
          <div>
            <p className="text-xs font-semibold text-slate-400">
              Your Trip Manager
            </p>
            <p className="font-bold text-slate-900">{active.manager.name}</p>
          </div>
        </div>
      ) : null}

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-500">
          Live Trip Schedule
        </h3>
        {active.itineraryItems.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No itinerary items yet for this trip.
          </p>
        ) : (
          <div className="mt-5">
            <ItineraryTimeline items={active.itineraryItems} />
          </div>
        )}
      </div>
    </div>
  );
}
