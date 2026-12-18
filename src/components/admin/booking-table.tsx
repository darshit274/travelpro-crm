import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";
import { tripStatusBadgeClassName } from "@/lib/trip-status";

export interface BookingRowData {
  id: string;
  bookingCode: string;
  customerName: string;
  customerAvatarUrl: string | null;
  destination: string;
  packageName: string;
  dates: string; // pre-formatted, e.g. "Jan 10 - Jan 17"
  managerName: string;
  managerAvatarUrl: string | null;
  tripStatus: string;
  paymentStatus: string;
  pendingAccountSetup: boolean;
}

/**
 * Admin bookings table, matching the prototype's `tripsTableHTML()` row
 * layout (customer, destination/package, dates, manager, status). Each row
 * is clickable and reports the booking's id via `onSelectBooking`. Pure
 * props-in, markup-out — no client-side state, so it does not need
 * "use client".
 */
export function BookingTable(props: {
  bookings: BookingRowData[];
  onSelectBooking: (bookingId: string) => void;
  onEditBooking: (bookingId: string) => void;
  onDeleteBooking: (bookingId: string) => void;
}) {
  const { bookings, onSelectBooking, onEditBooking, onDeleteBooking } = props;

  if (bookings.length === 0) {
    return (
      <div className="p-10 text-center text-xs text-slate-400">
        No trips match your current filter.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
            <th className="py-3.5 px-6 font-bold">Customer & ID</th>
            <th className="py-3.5 px-6 font-bold">Destination</th>
            <th className="py-3.5 px-6 font-bold">Dates</th>
            <th className="py-3.5 px-6 font-bold">Managed By</th>
            <th className="py-3.5 px-6 font-bold">Status</th>
            <th className="py-3.5 px-6 font-bold" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {bookings.map((booking) => (
            <tr
              key={booking.id}
              onClick={() => onSelectBooking(booking.id)}
              className="hover:bg-sky-50/40 cursor-pointer transition"
            >
              <td className="py-4 px-6">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={booking.customerName}
                    avatarUrl={booking.customerAvatarUrl}
                    sizeClassName="w-10 h-10"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-slate-900 text-xs">
                        {booking.customerName}
                      </p>
                      {booking.pendingAccountSetup ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">
                          Pending account setup
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      #{booking.bookingCode}
                    </p>
                  </div>
                </div>
              </td>
              <td className="py-4 px-6">
                <p className="font-bold text-slate-800 text-xs">
                  {booking.destination}
                </p>
                <p className="text-[11px] text-slate-500">
                  {booking.packageName}
                </p>
              </td>
              <td className="py-4 px-6">
                <p className="text-xs text-slate-600">{booking.dates}</p>
              </td>
              <td className="py-4 px-6">
                <div className="flex items-center gap-2">
                  <Avatar
                    name={booking.managerName}
                    avatarUrl={booking.managerAvatarUrl}
                    sizeClassName="w-7 h-7"
                  />
                  <p className="text-xs font-bold text-slate-800">
                    {booking.managerName}
                  </p>
                </div>
              </td>
              <td className="py-4 px-6">
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold mb-1 ${tripStatusBadgeClassName(booking.tripStatus)}`}
                >
                  {booking.tripStatus}
                </span>
                <p className="text-[11px] text-slate-500">
                  {booking.paymentStatus}
                </p>
              </td>
              <td className="py-4 px-6 text-right">
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectBooking(booking.id);
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-sky-600 hover:text-white text-slate-700 rounded-xl text-xs font-bold transition"
                  >
                    Inspect
                  </button>
                  <button
                    type="button"
                    aria-label="Edit"
                    onClick={(event) => {
                      event.stopPropagation();
                      onEditBooking(booking.id);
                    }}
                    className="p-1.5 bg-slate-100 hover:bg-sky-600 hover:text-white text-slate-700 rounded-xl transition"
                  >
                    <Icon name="pencil" className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete"
                    onClick={(event) => {
                      event.stopPropagation();
                      onDeleteBooking(booking.id);
                    }}
                    className="p-1.5 bg-slate-100 hover:bg-red-600 hover:text-white text-slate-700 rounded-xl transition"
                  >
                    <Icon name="trash-2" className="w-3.5 h-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
