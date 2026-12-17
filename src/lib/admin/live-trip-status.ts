export const LIVE_TRIP_STATUSES = ["Boarding Soon", "In Progress"] as const;

export function isLiveTripStatus(tripStatus: string): boolean {
  return (LIVE_TRIP_STATUSES as readonly string[]).includes(tripStatus);
}
