import { isLiveTripStatus, LIVE_TRIP_STATUSES } from "@/lib/admin/live-trip-status";

test("isLiveTripStatus is true for 'Boarding Soon' and 'In Progress'", () => {
  expect(isLiveTripStatus("Boarding Soon")).toBe(true);
  expect(isLiveTripStatus("In Progress")).toBe(true);
});

test("isLiveTripStatus is false for 'Upcoming' and any other string", () => {
  expect(isLiveTripStatus("Upcoming")).toBe(false);
  expect(isLiveTripStatus("Completed")).toBe(false);
});

test("LIVE_TRIP_STATUSES contains exactly the two live statuses", () => {
  expect([...LIVE_TRIP_STATUSES].sort()).toEqual(["Boarding Soon", "In Progress"]);
});
