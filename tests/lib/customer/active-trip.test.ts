import { expect, test } from "vitest";
import { pickActiveBooking } from "@/lib/customer/active-trip";

function booking(tripStatus: string, startDate: string, id = tripStatus) {
  return { id, tripStatus, startDate: new Date(startDate) };
}

test("returns null for an empty list", () => {
  expect(pickActiveBooking([])).toBeNull();
});

test("an In Progress trip outranks Boarding Soon and Upcoming", () => {
  const inProgress = booking("In Progress", "2026-01-01");
  const result = pickActiveBooking([
    booking("Upcoming", "2025-12-01"),
    booking("Boarding Soon", "2025-12-30"),
    inProgress,
  ]);

  expect(result).toBe(inProgress);
});

test("Boarding Soon outranks Upcoming when there is no In Progress trip", () => {
  const boardingSoon = booking("Boarding Soon", "2026-02-01");
  const result = pickActiveBooking([
    booking("Upcoming", "2025-11-01"),
    boardingSoon,
  ]);

  expect(result).toBe(boardingSoon);
});

test("ties within the same status break on the earlier start date", () => {
  const sooner = booking("Upcoming", "2026-01-05", "sooner");
  const later = booking("Upcoming", "2026-03-01", "later");

  expect(pickActiveBooking([later, sooner])).toBe(sooner);
});

test("an unrecognized trip status sorts last", () => {
  const upcoming = booking("Upcoming", "2026-06-01");
  const weird = booking("Cancelled", "2026-01-01");

  expect(pickActiveBooking([weird, upcoming])).toBe(upcoming);
});
