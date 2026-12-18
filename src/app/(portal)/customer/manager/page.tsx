import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth/session";
import { pickActiveBooking } from "@/lib/customer/active-trip";
import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";
import { PortalEmptyState } from "@/components/shared/empty-state";
import { getThreadMessages } from "@/app/(portal)/shared/messages-actions";
import { MessageThread } from "@/components/chat/message-thread";

/**
 * Customer portal "My Trip Manager" page — contact card for the manager
 * assigned to the same "active" booking `my-trip` surfaces (via the same
 * `pickActiveBooking` priority), so the manager shown here is always the
 * one actually handling the trip the customer would recognize. Below the
 * contact card, a live `MessageThread` for the same booking.
 */
export default async function Page(): Promise<JSX.Element> {
  const userId = await getSessionUserId();

  const bookings = userId
    ? await prisma.booking.findMany({
        where: { customerId: userId },
        include: { manager: true },
      })
    : [];

  const active = pickActiveBooking(bookings);
  const manager = active?.manager ?? null;

  if (!active || !manager) {
    return (
      <PortalEmptyState
        icon="headphones"
        title="No trip manager assigned yet"
        message="Once a trip manager is assigned to your booking, their contact details will show up here."
      />
    );
  }

  const threadResult = await getThreadMessages(active.id);
  const initialMessages = Array.isArray(threadResult) ? threadResult : [];

  return (
    <div className="space-y-6">
      <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <Avatar
            name={manager.name}
            avatarUrl={manager.avatarUrl}
            sizeClassName="h-16 w-16"
          />
          <div>
            <p className="text-xs font-semibold text-slate-400">
              Your Trip Manager for {active.destination}
            </p>
            <h2 className="text-lg font-extrabold text-slate-900">
              {manager.name}
            </h2>
          </div>
        </div>

        <div className="mt-5 space-y-3 border-t border-slate-100 pt-5 text-sm">
          <a
            href={`mailto:${manager.email}`}
            className="flex items-center gap-2 font-semibold text-sky-600 hover:text-sky-700"
          >
            <Icon name="mail" className="h-4 w-4 text-slate-400" />
            {manager.email}
          </a>
          {manager.phone ? (
            <a
              href={`tel:${manager.phone}`}
              className="flex items-center gap-2 font-semibold text-sky-600 hover:text-sky-700"
            >
              <Icon name="phone" className="h-4 w-4 text-slate-400" />
              {manager.phone}
            </a>
          ) : null}
        </div>
      </div>

      <MessageThread
        bookingId={active.id}
        currentUserId={userId!}
        initialMessages={initialMessages}
      />
    </div>
  );
}
