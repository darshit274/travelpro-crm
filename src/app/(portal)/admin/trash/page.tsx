import { prismaWithDeleted } from "@/lib/prisma";
import { TrashPageClient } from "@/components/admin/trash-page-client";

/**
 * Admin "Trash" page (async Server Component). Lists soft-deleted
 * `Booking`/`User` rows via `prismaWithDeleted` — the only reads in the
 * app allowed to see past the default `prisma` export's soft-delete
 * filter — and hands them to `TrashPageClient` for the Restore buttons.
 */
export default async function Page(): Promise<JSX.Element> {
  const [bookings, users] = await Promise.all([
    prismaWithDeleted.booking.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
    }),
    prismaWithDeleted.user.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Trash</h1>
        <p className="mt-1 text-sm text-slate-500">
          Soft-deleted trips and accounts. Restoring one makes it active again.
        </p>
      </div>

      <TrashPageClient
        bookings={bookings.map((booking) => ({
          id: booking.id,
          label: `${booking.destination} · ${booking.bookingCode}`,
        }))}
        users={users.map((user) => ({
          id: user.id,
          label: `${user.name} (${user.role})`,
        }))}
      />
    </div>
  );
}
