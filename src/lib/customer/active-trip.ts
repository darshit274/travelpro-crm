const TRIP_STATUS_PRIORITY: Record<string, number> = {
  "In Progress": 0,
  "Boarding Soon": 1,
  Upcoming: 2,
};

/**
 * Picks the one booking to show as "My Active Trip": a trip happening
 * right now outranks one about to start, which in turn outranks a
 * further-out upcoming trip (and any other/unrecognized status sorts
 * last). Ties within the same status break on the earlier start date, so
 * a customer with two "Upcoming" trips sees the nearer one first.
 */
export function pickActiveBooking<
  T extends { tripStatus: string; startDate: Date },
>(bookings: T[]): T | null {
  if (bookings.length === 0) {
    return null;
  }

  return [...bookings].sort((a, b) => {
    const priorityDiff =
      (TRIP_STATUS_PRIORITY[a.tripStatus] ?? 3) -
      (TRIP_STATUS_PRIORITY[b.tripStatus] ?? 3);
    if (priorityDiff !== 0) {
      return priorityDiff;
    }
    return a.startDate.getTime() - b.startDate.getTime();
  })[0];
}
