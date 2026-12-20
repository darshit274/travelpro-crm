import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth/session";
import { CheckpointList } from "@/components/staff/checkpoint-list";

/**
 * Staff portal "Today's Checkpoints" page — every pending (not completed)
 * checkpoint assigned to this staff member across all of their bookings,
 * soonest first, so an overdue one naturally sorts to the top. Rendering
 * is handed to the client `CheckpointList`, which owns the real
 * "Mark complete" action.
 */
export default async function Page(): Promise<JSX.Element> {
  const userId = await getSessionUserId();

  const checkpoints = userId
    ? await prisma.checkpoint.findMany({
        where: { staffId: userId, isCompleted: false, booking: { deletedAt: null } },
        include: { booking: { include: { customer: true } } },
        orderBy: { scheduledTime: "asc" },
      })
    : [];

  const now = Date.now();

  return (
    <CheckpointList
      checkpoints={checkpoints.map((checkpoint) => ({
        id: checkpoint.id,
        taskDescription: checkpoint.taskDescription,
        scheduledTime: checkpoint.scheduledTime.toISOString(),
        isOverdue: checkpoint.scheduledTime.getTime() < now,
        customerName: checkpoint.booking.customer.name,
        destination: checkpoint.booking.destination,
      }))}
    />
  );
}
