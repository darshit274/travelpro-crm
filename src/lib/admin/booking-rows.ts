import type { BookingRowData } from "@/components/admin/booking-table";

/**
 * Shared booking-row mapping logic for every admin Server Component that
 * lists bookings (Overview, All Ongoing Trips, Customers & Bookings) — was
 * previously copied verbatim into each of those three `page.tsx` files.
 */

const dateRangeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

export function formatDateRange(startDate: Date, endDate: Date): string {
  return `${dateRangeFormatter.format(startDate)} - ${dateRangeFormatter.format(endDate)}`;
}

export type BookingWithRelations = {
  id: string;
  bookingCode: string;
  destination: string;
  packageName: string;
  startDate: Date;
  endDate: Date;
  tripStatus: string;
  paymentStatus: string;
  customer: { name: string; accountStatus: string; avatarUrl: string | null };
  manager: { name: string; avatarUrl: string | null } | null;
};

export function toBookingRowData(booking: BookingWithRelations): BookingRowData {
  return {
    id: booking.id,
    bookingCode: booking.bookingCode,
    customerName: booking.customer.name,
    customerAvatarUrl: booking.customer.avatarUrl,
    destination: booking.destination,
    packageName: booking.packageName,
    dates: formatDateRange(booking.startDate, booking.endDate),
    managerName: booking.manager?.name ?? "Unassigned",
    managerAvatarUrl: booking.manager?.avatarUrl ?? null,
    tripStatus: booking.tripStatus,
    paymentStatus: booking.paymentStatus,
    pendingAccountSetup: booking.customer.accountStatus === "invited",
  };
}
