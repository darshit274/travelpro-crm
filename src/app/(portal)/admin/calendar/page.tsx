import { prisma } from "@/lib/prisma";
import { MonthCalendar } from "@/components/shared/month-calendar";

/**
 * Admin "Calendar" page (async Server Component). Plots every booking's
 * departure date and every pending checkpoint's scheduled time on one
 * month grid, the current month, read-only.
 */
export default async function Page(): Promise<JSX.Element> {
  const [bookings, checkpoints] = await Promise.all([
    prisma.booking.findMany({ select: { destination: true, startDate: true } }),
    prisma.checkpoint.findMany({
      where: { isCompleted: false },
      select: { taskDescription: true, scheduledTime: true },
    }),
  ]);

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

  // Defaults to the earliest event's month rather than always "today" —
  // demo/seed data often lands in a fixed month, and a calendar that
  // opens on an empty "today" grid when every booking is elsewhere would
  // look broken to an admin trying out the feature.
  const month = events.length > 0
    ? events.reduce((earliest, event) => (event.dateObject < earliest ? event.dateObject : earliest), events[0].dateObject)
    : new Date();

  return <MonthCalendar month={month} events={events.map(({ date, label }) => ({ date, label }))} />;
}
