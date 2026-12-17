import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";

/**
 * Admin customer account row/card: avatar, name, email, the existing
 * "Pending account setup" badge style (matching `CustomerBookingCard`'s
 * markup) when `accountStatus === "invited"`, a booking-count chip, and
 * View/Edit/Delete icon buttons — following `StaffCard`'s Edit/Delete
 * icon-button placement convention, plus a View control for opening
 * `CustomerProfileModal`.
 *
 * Pure props-in, markup-out. The actual view/edit/delete state and modals
 * live in the Customers page client, not here.
 */
export function CustomerRow(props: {
  customer: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    accountStatus: "invited" | "active";
    bookingCount: number;
  };
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
}): JSX.Element {
  const { customer, onView, onEdit, onDelete } = props;

  return (
    <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-sm flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <Avatar
          name={customer.name}
          avatarUrl={customer.avatarUrl}
          sizeClassName="w-12 h-12"
          roundedClassName="rounded-2xl"
        />
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              {customer.name}
            </h3>
            {customer.accountStatus === "invited" ? (
              <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 text-amber-700">
                Pending account setup
              </span>
            ) : null}
          </div>
          <p className="text-xs text-slate-500">{customer.email}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="px-3 py-1 bg-sky-50 text-sky-700 rounded-xl text-xs font-bold">
          {customer.bookingCount} booking{customer.bookingCount === 1 ? "" : "s"}
        </span>
        <button
          type="button"
          aria-label="View"
          onClick={onView}
          className="p-1.5 bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-700 rounded-xl transition"
        >
          <Icon name="eye" className="w-3.5 h-3.5" />
        </button>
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
  );
}
