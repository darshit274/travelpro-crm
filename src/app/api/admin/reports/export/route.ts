import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";
import { buildCreatedAtFilter } from "@/lib/admin/date-range";

const CSV_HEADER = "Booking Code,Destination,Total Price,Payment Status,Created At";

/**
 * Comma-escapes a CSV field by wrapping it in quotes when it contains a
 * comma — matches the plan's "values comma-escaped if they contain a
 * comma" rule; no other CSV special characters appear in this data.
 */
function csvField(value: string): string {
  return value.includes(",") ? `"${value}"` : value;
}

/**
 * CSV export of the bookings behind the Reports page. Checks
 * `getSessionRole` directly, since this route isn't covered by
 * `middleware.ts`'s matcher.
 */
export async function GET(request: Request): Promise<Response> {
  const supabase = await createServerSupabaseClient();
  const role = await getSessionRole(supabase);

  if (role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const bookings = await prisma.booking.findMany({
    where: buildCreatedAtFilter(from, to),
    select: {
      bookingCode: true,
      destination: true,
      totalPrice: true,
      paymentStatus: true,
      createdAt: true,
    },
  });

  const rows = bookings.map((booking) =>
    [
      booking.bookingCode,
      csvField(booking.destination),
      String(booking.totalPrice),
      booking.paymentStatus,
      booking.createdAt.toISOString(),
    ].join(",")
  );
  const csv = [CSV_HEADER, ...rows].join("\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": "attachment; filename=bookings.csv",
    },
  });
}
