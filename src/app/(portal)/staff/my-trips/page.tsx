import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth/session";
import { formatCurrency } from "@/lib/format";
import { tripStatusBadgeClassName } from "@/lib/trip-status";
import { Avatar } from "@/components/shared/avatar";
import { PortalEmptyState } from "@/components/shared/empty-state";
import { ReassignControl } from "@/components/staff/reassign-control";

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

/**
 * Staff portal "My Assigned Trips" page — every booking where this staff
 * member is the manager, soonest start date first. First real content
 * this page has shown (it was a `PortalPlaceholder` stub before).
 */
export default async function Page(): Promise<JSX.Element> {
  const userId = await getSessionUserId();

  const caller = userId
    ? await prisma.user.findUnique({ where: { id: userId }, select: { staffRank: true } })
    : null;
  const isSenior = caller?.staffRank === "senior";

  const staffOptions = isSenior
    ? (await prisma.user.findMany({ where: { role: "staff" }, select: { id: true, name: true } }))
    : [];

  const bookings = userId
    ? await prisma.booking.findMany({
        where: { managerId: userId },
        include: { customer: true },
        orderBy: { startDate: "asc" },
      })
    : [];

  if (bookings.length === 0) {
    return (
      <PortalEmptyState
        icon="briefcase"
        title="No trips assigned yet"
        message="Once an admin assigns you as a trip's manager, it will show up here."
      />
    );
  }

  return (
    <div className="space-y-4">
      {bookings.map((booking) => (
        <div
          key={booking.id}
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <Avatar
                name={booking.customer.name}
                avatarUrl={booking.customer.avatarUrl}
                sizeClassName="h-11 w-11"
              />
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-slate-900">
                    {booking.destination}
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tripStatusBadgeClassName(booking.tripStatus)}`}
                  >
                    {booking.tripStatus}
                  </span>
                </div>
                <p className="text-sm text-slate-500">
                  {booking.packageName} · {booking.customer.name}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold text-slate-400">
                {formatDate(booking.startDate)} – {formatDate(booking.endDate)}
              </p>
              <p className="mt-0.5 font-bold text-slate-900">
                {formatCurrency(booking.totalPrice)}
              </p>
            </div>
          </div>
          {isSenior && (
            <div className="mt-4 border-t border-slate-100 pt-4">
              <ReassignControl
                bookingId={booking.id}
                currentManagerId={booking.managerId ?? ""}
                staffOptions={staffOptions}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
