import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth/session";
import { PortalEmptyState } from "@/components/shared/empty-state";

/**
 * Senior-staff-only roster: every staff member's assigned trips and
 * pending checkpoints, read-only. Nav (`src/app/(portal)/layout.tsx`)
 * already hides the link for junior staff, but this page double-checks
 * server-side since nav visibility alone is not an auth boundary.
 */
export default async function Page(): Promise<JSX.Element> {
  const userId = await getSessionUserId();

  const caller = userId
    ? await prisma.user.findUnique({ where: { id: userId }, select: { staffRank: true } })
    : null;

  if (caller?.staffRank !== "senior") {
    return (
      <PortalEmptyState
        icon="users"
        title="Senior staff only"
        message="Team Overview is available to senior staff members."
      />
    );
  }

  const staff = await prisma.user.findMany({
    where: { role: "staff" },
    include: {
      bookingsAsManager: {
        where: { deletedAt: null },
        include: {
          checkpoints: { where: { isCompleted: false } },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-4">
      {staff.map((member) => (
        <div
          key={member.id}
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h3 className="font-extrabold text-slate-900">{member.name}</h3>
          <p className="text-xs font-semibold text-slate-400">
            {member.bookingsAsManager.length} assigned trip
            {member.bookingsAsManager.length === 1 ? "" : "s"}
          </p>
          {member.bookingsAsManager.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No trips assigned.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {member.bookingsAsManager.map((booking) => (
                <li key={booking.id} className="text-sm text-slate-600">
                  {booking.destination} ·{" "}
                  {booking.checkpoints.length} pending checkpoint
                  {booking.checkpoints.length === 1 ? "" : "s"}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
