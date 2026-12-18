import { prisma } from "@/lib/prisma";
import { Icon } from "@/components/shared/icon";
import { KpiCard } from "@/components/admin/kpi-card";
import { RevenueChart } from "@/components/admin/revenue-chart";
import { TopDestinations } from "@/components/admin/top-destinations";
import { ManagerPerformanceTable } from "@/components/admin/manager-performance-table";
import { PAID_PAYMENT_STATUSES } from "@/lib/admin/booking-status";

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const TOP_DESTINATIONS_LIMIT = 4;

/**
 * Formats a KPI revenue total the same way the Overview page does ("$224,500",
 * no cents) — kept consistent with `overview/page.tsx`'s `formatRevenue`.
 */
function formatRevenue(value: number): string {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

type RevenueBookingRow = {
  totalPrice: unknown;
  paymentStatus: string;
  destination: string;
  createdAt: Date;
  customerId: string;
  managerId: string | null;
  manager: { name: string } | null;
};

/**
 * Admin "Revenue & Reports" page (async Server Component). Fetches every
 * booking once, then derives all KPIs/breakdowns from that single result
 * set: YTD Revenue and Average Booking Value only count bookings whose
 * `paymentStatus` is "Paid in Full" or "Partially Paid" — the same
 * revenue-inclusion rule the Overview page (Task 5) applies — while Repeat
 * Traveler Rate counts distinct customers across ALL bookings regardless of
 * payment status. Does not use `AdminPageClient`: no booking-detail/new-
 * booking modal belongs on this page.
 */
export default async function Page({
  searchParams = {},
}: {
  searchParams?: { from?: string; to?: string };
} = {}): Promise<JSX.Element> {
  const { from, to } = searchParams;
  const createdAt =
    from && to ? { createdAt: { gte: new Date(from), lte: new Date(to) } } : {};

  const bookings: RevenueBookingRow[] = await prisma.booking.findMany({
    where: createdAt,
    select: {
      totalPrice: true,
      paymentStatus: true,
      destination: true,
      createdAt: true,
      customerId: true,
      managerId: true,
      manager: { select: { name: true } },
    },
  });

  const paidBookings = bookings.filter((booking) =>
    PAID_PAYMENT_STATUSES.includes(booking.paymentStatus)
  );

  const ytdRevenue = paidBookings.reduce((sum, booking) => sum + Number(booking.totalPrice), 0);
  const averageBookingValue = paidBookings.length > 0 ? ytdRevenue / paidBookings.length : 0;

  const bookingCountsByCustomer = new Map<string, number>();
  for (const booking of bookings) {
    bookingCountsByCustomer.set(
      booking.customerId,
      (bookingCountsByCustomer.get(booking.customerId) ?? 0) + 1
    );
  }
  const distinctCustomerCount = bookingCountsByCustomer.size;
  const repeatCustomerCount = [...bookingCountsByCustomer.values()].filter(
    (count) => count > 1
  ).length;
  const repeatTravelerRate =
    distinctCustomerCount > 0
      ? Math.round((repeatCustomerCount / distinctCustomerCount) * 100)
      : 0;

  const destinationTotals = new Map<string, { totalValue: number; bookingCount: number }>();
  for (const booking of paidBookings) {
    const entry = destinationTotals.get(booking.destination) ?? {
      totalValue: 0,
      bookingCount: 0,
    };
    entry.totalValue += Number(booking.totalPrice);
    entry.bookingCount += 1;
    destinationTotals.set(booking.destination, entry);
  }
  const destinations = [...destinationTotals.entries()]
    .map(([name, totals]) => ({ name, ...totals }))
    .sort((a, b) => b.totalValue - a.totalValue)
    .slice(0, TOP_DESTINATIONS_LIMIT);

  const monthlyTotals = new Map<string, number>();
  for (const booking of paidBookings) {
    const label = MONTH_LABELS[booking.createdAt.getMonth()];
    monthlyTotals.set(label, (monthlyTotals.get(label) ?? 0) + Number(booking.totalPrice));
  }
  const months = MONTH_LABELS.filter((label) => monthlyTotals.has(label)).map((label) => ({
    label,
    amount: monthlyTotals.get(label) ?? 0,
  }));

  const managerTotals = new Map<
    string,
    { managerName: string; revenueTotal: number; bookingCount: number }
  >();
  for (const booking of paidBookings) {
    if (!booking.managerId || !booking.manager) continue;
    const entry = managerTotals.get(booking.managerId) ?? {
      managerName: booking.manager.name,
      revenueTotal: 0,
      bookingCount: 0,
    };
    entry.revenueTotal += Number(booking.totalPrice);
    entry.bookingCount += 1;
    managerTotals.set(booking.managerId, entry);
  }
  const managerRows = [...managerTotals.values()]
    .sort((a, b) => b.revenueTotal - a.revenueTotal)
    .map((entry) => ({
      managerName: entry.managerName,
      bookingCount: entry.bookingCount,
      revenueTotal: formatRevenue(entry.revenueTotal),
    }));

  const exportParams = new URLSearchParams();
  if (from) exportParams.set("from", from);
  if (to) exportParams.set("to", to);
  const exportHref = `/api/admin/reports/export${exportParams.size > 0 ? `?${exportParams}` : ""}`;

  return (
    <div className="space-y-6">
      <form method="get" className="flex items-end gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">From</label>
          <input
            name="from"
            type="date"
            defaultValue={from}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">To</label>
          <input
            name="to"
            type="date"
            defaultValue={to}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
          />
        </div>
        <button
          type="submit"
          className="px-3.5 py-2.5 bg-slate-900 text-white text-xs font-bold rounded-xl"
        >
          Filter
        </button>
      </form>

      <div className="grid sm:grid-cols-3 gap-4">
        <KpiCard
          title="YTD Revenue"
          value={formatRevenue(ytdRevenue)}
          subtitle="Across paid and partially paid bookings"
          icon="wallet"
          colorClassName="text-emerald-600 bg-emerald-50"
        />
        <KpiCard
          title="Average Booking Value"
          value={formatRevenue(averageBookingValue)}
          subtitle="Luxury & custom packages"
          icon="sparkles"
          colorClassName="text-sky-600 bg-sky-50"
        />
        <KpiCard
          title="Repeat Traveler Rate"
          value={`${repeatTravelerRate}%`}
          subtitle="Customers with more than one booking"
          icon="repeat"
          colorClassName="text-purple-600 bg-purple-50"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <RevenueChart
            months={months}
            headerExtra={
              <a
                href={exportHref}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-xs font-bold rounded-xl flex items-center gap-1.5"
              >
                <Icon name="download" className="w-3.5 h-3.5" /> Export CSV
              </a>
            }
          />
        </div>
        <TopDestinations destinations={destinations} />
      </div>

      <ManagerPerformanceTable rows={managerRows} />
    </div>
  );
}
