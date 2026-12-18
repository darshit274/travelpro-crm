/**
 * Maps a booking's `tripStatus` to the prototype's per-status badge
 * classes (index.html's `bookings` data: "In Progress" → emerald,
 * "Boarding Soon" → amber, "Upcoming" → sky). Shared by the admin portal
 * (`BookingTable`, `BookingDetailModal`, `CustomerProfileModal`) and the
 * customer portal so the same trip status always renders the same
 * color-coded badge. Falls back to the neutral sky classes for any other
 * status string.
 */
const TRIP_STATUS_BADGE_CLASSNAME: Record<string, string> = {
  "In Progress": "bg-emerald-100 text-emerald-700",
  "Boarding Soon": "bg-amber-100 text-amber-700",
  Upcoming: "bg-sky-100 text-sky-700",
};

export function tripStatusBadgeClassName(tripStatus: string): string {
  return TRIP_STATUS_BADGE_CLASSNAME[tripStatus] ?? "bg-sky-100 text-sky-700";
}
