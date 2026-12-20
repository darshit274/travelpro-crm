import { prisma } from "@/lib/prisma";
import { MonthCalendar } from "@/components/shared/month-calendar";
import { addMonths, formatMonthParam, parseMonthParam } from "@/lib/shared/month-param";

/**
 * Admin "Calendar" page (async Server Component). Plots every booking's
 * departure date and every pending checkpoint's scheduled time on one
 * month grid. Defaults to the real current month (`?month` absent or
 * malformed), navigable via Prev/Next links that carry `?month=YYYY-MM`.
 */
export default async function Page({
  searchParams = {},
}: {
  searchParams?: { month?: string };
} = {}): Promise<JSX.Element> {
  const month = parseMonthParam(searchParams.month, new Date());

  const [bookings, checkpoints] = await Promise.all([
    prisma.booking.findMany({ select: { destination: true, startDate: true } }),
    prisma.checkpoint.findMany({
      where: { isCompleted: false, booking: { deletedAt: null } },
      select: { taskDescription: true, scheduledTime: true },
    }),
  ]);

  const events = [
    ...bookings.map((booking) => ({
      date: booking.startDate.toISOString().slice(0, 10),
      label: `${booking.destination} departs`,
    })),
    ...checkpoints.map((checkpoint) => ({
      date: checkpoint.scheduledTime.toISOString().slice(0, 10),
      label: checkpoint.taskDescription,
    })),
  ];

  const prevHref = `?month=${formatMonthParam(addMonths(month, -1))}`;
  const nextHref = `?month=${formatMonthParam(addMonths(month, 1))}`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900">
          {month.toLocaleString("en-US", { month: "long", year: "numeric" })}
        </h2>
        <div className="flex gap-2 text-xs font-bold text-slate-600">
          <a href={prevHref} className="rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50">
            Prev
          </a>
          <a href={nextHref} className="rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50">
            Next
          </a>
        </div>
      </div>
      <MonthCalendar month={month} events={events} />
    </div>
  );
}
