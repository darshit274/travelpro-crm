import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";

/**
 * Admin trip-manager (staff) card, matching the prototype's
 * `renderAdminStaff` card layout (avatar, name, status badge,
 * region/rating line, capacity usage, and a list of currently-managed
 * trips, or an "Available for new trip assignments" empty state).
 *
 * Pure props-in, markup-out. Edit/Delete are icon buttons next to the
 * capacity badge; the actual edit/delete state and modals live in
 * `StaffPageClient`, not here.
 */
export function StaffCard(props: {
  staff: {
    id: string;
    name: string;
    region: string | null;
    status: string | null;
    rating: number | null;
    capacity: number | null;
    avatarUrl: string | null;
  };
  assignedBookings: Array<{
    id: string;
    bookingCode: string;
    customerName: string;
    destination: string;
  }>;
  onEdit: () => void;
  onDelete: () => void;
}): JSX.Element {
  const { staff, assignedBookings, onEdit, onDelete } = props;

  const region = staff.region ?? "Unassigned";
  const ratingLabel = staff.rating === null ? "Not yet rated" : `★ ${staff.rating}`;
  const capacityLabel =
    staff.capacity === null
      ? `${assignedBookings.length} trips`
      : `${assignedBookings.length}/${staff.capacity} trips`;

  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-4">
          <Avatar
            name={staff.name}
            avatarUrl={staff.avatarUrl}
            sizeClassName="w-14 h-14"
            roundedClassName="rounded-2xl"
          />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">{staff.name}</h3>
              {staff.status ? (
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                    staff.status === "Online"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {staff.status}
                </span>
              ) : null}
            </div>
            <p className="text-xs text-slate-500">{region}</p>
            <p className="text-xs font-bold text-amber-500 mt-1">{ratingLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="px-3 py-1 bg-sky-50 text-sky-700 rounded-xl text-xs font-bold">
            {capacityLabel}
          </span>
          <button
            type="button"
            aria-label="Edit"
            onClick={onEdit}
            className="p-1.5 bg-slate-100 hover:bg-sky-600 hover:text-white text-slate-700 rounded-xl transition"
          >
            <Icon name="pencil" className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Delete"
            onClick={onDelete}
            className="p-1.5 bg-slate-100 hover:bg-red-600 hover:text-white text-slate-700 rounded-xl transition"
          >
            <Icon name="trash-2" className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="bg-slate-50 p-3.5 rounded-2xl space-y-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Currently Managing
        </p>
        {assignedBookings.length ? (
          assignedBookings.map((booking) => (
            <div
              key={booking.id}
              className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-slate-200/70"
            >
              <span className="text-xs font-bold text-slate-800">
                {booking.customerName}{" "}
                <span className="font-normal text-slate-400">• {booking.destination}</span>
              </span>
              <span className="text-[10px] font-bold text-sky-600">#{booking.bookingCode}</span>
            </div>
          ))
        ) : (
          <p className="text-xs text-slate-400 italic">
            Available for new trip assignments
          </p>
        )}
      </div>
    </div>
  );
}
