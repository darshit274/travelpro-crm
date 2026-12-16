import { tripStatusBadgeClassName } from "./trip-status";
import type { BookingRowData } from "./booking-table";

/**
 * Admin customer/booking card, matching the prototype's
 * `renderAdminCustomers` card layout (avatar initial, customer name,
 * booking code, status badge, destination/dates, manager info, "Open
 * Profile →" link). Pure props-in, markup-out — clicking "Open Profile"
 * just calls `onOpen`, which the page wires to `AdminPageClient`'s
 * `selectedBookingId` state so the shared `BookingDetailModal` opens.
 */
export function CustomerBookingCard(props: {
  booking: BookingRowData;
  onOpen: () => void;
}): JSX.Element {
  const { booking, onOpen } = props;

  return (
    <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm hover:border-sky-300 transition flex flex-col justify-between">
      <div>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center text-base font-bold">
              {booking.customerName.charAt(0).toUpperCase()}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {booking.customerName}
              </h3>
              <p className="text-[11px] text-slate-400">
                Booking #<span>{booking.bookingCode}</span>
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${tripStatusBadgeClassName(booking.tripStatus)}`}
          >
            {booking.tripStatus}
          </span>
        </div>
        <div className="mt-4 space-y-1.5 text-xs text-slate-600 border-t border-slate-100 pt-3">
          <p>
            <span className="font-semibold text-slate-800">
              {booking.destination}
            </span>{" "}
            ({booking.dates})
          </p>
          <p className="text-slate-500">{booking.packageName}</p>
        </div>
      </div>
      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-600">
            {booking.managerName}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="text-xs font-bold text-sky-600 hover:text-sky-800"
        >
          Open Profile <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}
