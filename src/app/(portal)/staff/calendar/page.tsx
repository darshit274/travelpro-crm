import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth/session";
import { MonthCalendar } from "@/components/shared/month-calendar";

/**
 * Staff portal "Calendar" page — same shape as the admin calendar
 * (Task 21), scoped to this staff member's own bookings and pending
 * checkpoints.
 */
export default async function Page(): Promise<JSX.Element> {
  const userId = await getSessionUserId();

  const [bookings, checkpoints] = userId
    ? await Promise.all([
        prisma.booking.findMany({
          where: { managerId: userId },
          select: { destination: true, startDate: true },
        }),
        prisma.checkpoint.findMany({
          where: { staffId: userId, isCompleted: false },
          select: { taskDescription: true, scheduledTime: true },
        }),
      ])
    : [[], []];

  const events = [
    ...bookings.map((booking) => ({
      date: booking.startDate.toISOString().slice(0, 10),
      dateObject: booking.startDate,
      label: `${booking.destination} departs`,
    })),
    ...checkpoints.map((checkpoint) => ({
      date: checkpoint.scheduledTime.toISOString().slice(0, 10),
      dateObject: checkpoint.scheduledTime,
      label: checkpoint.taskDescription,
    })),
  ];

  const month = events.length > 0
    ? events.reduce((earliest, event) => (event.dateObject < earliest ? event.dateObject : earliest), events[0].dateObject)
    : new Date();

  return <MonthCalendar month={month} events={events.map(({ date, label }) => ({ date, label }))} />;
}
