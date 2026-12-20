import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth/session";
import { PortalEmptyState } from "@/components/shared/empty-state";
import { InboxClient } from "@/components/staff/inbox-client";

/**
 * Staff portal "Customer Inbox" page — thin server page, same
 * `managerId: userId` scoping as before, handing the booking list off to
 * `InboxClient` (a Client Component) to own the "pick a thread" state and
 * the live `MessageThread` it opens.
 */
export default async function Page(): Promise<JSX.Element> {
  const userId = await getSessionUserId();

  const bookings = userId
    ? await prisma.booking.findMany({
        where: { managerId: userId },
        include: {
          customer: true,
          messages: { orderBy: { createdAt: "desc" }, take: 1 },
          _count: {
            select: { messages: { where: { isRead: false, receiverId: userId } } },
          },
        },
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
    <InboxClient
      bookings={bookings.map((booking) => ({
        id: booking.id,
        customerName: booking.customer.name,
        customerAvatarUrl: booking.customer.avatarUrl,
        destination: booking.destination,
        lastMessageText: booking.messages[0]?.messageText ?? null,
        unreadCount: booking._count.messages,
      }))}
      currentUserId={userId!}
    />
  );
}
