import { prisma } from "@/lib/prisma";
import { KpiCard } from "@/components/admin/kpi-card";
import { AdminPageClient } from "@/components/admin/admin-page-client";
import { ManagerWorkload } from "@/components/admin/manager-workload";
import type { BookingRowData } from "@/components/admin/booking-table";

const LIVE_TRIP_STATUSES = ["In Progress", "Boarding Soon"];
const PAID_PAYMENT_STATUSES = ["Paid in Full", "Partially Paid"];
const URGENT_CHECKPOINT_WINDOW_MS = 24 * 60 * 60 * 1000;

const dateRangeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

function formatDateRange(startDate: Date, endDate: Date): string {
  return `${dateRangeFormatter.format(startDate)} - ${dateRangeFormatter.format(endDate)}`;
}

/**
 * Formats a KPI revenue total the same way the prototype does ("$224,500",
 * no cents) — distinct from `actions.ts`'s per-booking `formatCurrency`,
 * which keeps cents for a single booking's detail view.
 */
function formatRevenue(value: unknown): string {
  return `$${Number(value ?? 0).toLocaleString("en-US")}`;
}

type BookingWithRelations = {
  id: string;
  bookingCode: string;
  destination: string;
  packageName: string;
  startDate: Date;
  endDate: Date;
  tripStatus: string;
  paymentStatus: string;
  customer: { name: string; accountStatus: string };
  manager: { name: string } | null;
};

function toBookingRowData(booking: BookingWithRelations): BookingRowData {
  return {
    id: booking.id,
    bookingCode: booking.bookingCode,
    customerName: booking.customer.name,
    destination: booking.destination,
    packageName: booking.packageName,
    dates: formatDateRange(booking.startDate, booking.endDate),
    managerName: booking.manager?.name ?? "Unassigned",
    tripStatus: booking.tripStatus,
    paymentStatus: booking.paymentStatus,
    pendingAccountSetup: booking.customer.accountStatus === "invited",
  };
}

/**
 * Admin "Overview" page (async Server Component). Computes the four
 * headline KPIs and the Manager Workload widget straight from Prisma, then
 * hands the most recent bookings off to the shared `AdminPageClient` for
 * the snapshot table + booking modals.
 */
export default async function Page(): Promise<JSX.Element> {
  const [recentBookings, liveTripsCount, revenueAgg, staff, urgentCheckpointsCount] =
    await Promise.all([
      prisma.booking.findMany({
        include: { customer: true, manager: true },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.booking.count({
        where: { tripStatus: { in: LIVE_TRIP_STATUSES } },
      }),
      prisma.booking.aggregate({
        _sum: { totalPrice: true },
        where: { paymentStatus: { in: PAID_PAYMENT_STATUSES } },
      }),
      prisma.user.findMany({
        where: { role: "staff" },
        include: { _count: { select: { bookingsAsManager: true } } },
      }),
      prisma.checkpoint.count({
        where: {
          isCompleted: false,
          scheduledTime: { lte: new Date(Date.now() + URGENT_CHECKPOINT_WINDOW_MS) },
        },
      }),
    ]);

  const bookings: BookingRowData[] = recentBookings.map(toBookingRowData);
  const managers = staff.map((member) => ({ id: member.id, name: member.name }));
  const workloadEntries = staff.map((member) => ({
    id: member.id,
    name: member.name,
    region: member.region,
    capacity: member.capacity ?? 0,
    assignedCount: member._count.bookingsAsManager,
  }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Live Ongoing Trips"
          value={String(liveTripsCount)}
          subtitle="Active travelers right now"
          icon="plane-takeoff"
          colorClassName="text-sky-600 bg-sky-50"
        />
        <KpiCard
          title="Total Bookings Value"
          value={formatRevenue(revenueAgg._sum.totalPrice)}
          subtitle="Across paid and partially paid bookings"
          icon="dollar-sign"
          colorClassName="text-emerald-600 bg-emerald-50"
        />
        <KpiCard
          title="Active Trip Managers"
          value={`${staff.length} Staff`}
          subtitle="Trip managers currently on staff"
          icon="user-check"
          colorClassName="text-teal-600 bg-teal-50"
        />
        <KpiCard
          title="Urgent Checkpoints"
          value={`${urgentCheckpointsCount} Pending`}
          subtitle="Due within 24 hours or overdue"
          icon="bell-ring"
          colorClassName="text-amber-600 bg-amber-50"
        />
      </div>

      <AdminPageClient bookings={bookings} managers={managers}>
        <ManagerWorkload staff={workloadEntries} />
      </AdminPageClient>
    </div>
  );
}
