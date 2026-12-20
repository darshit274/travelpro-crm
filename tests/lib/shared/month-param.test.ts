import { expect, test } from "vitest";
import { addMonths, formatMonthParam, parseMonthParam } from "@/lib/shared/month-param";

test("parseMonthParam defaults to the real current month when no param is given", () => {
  const now = new Date("2026-03-15");

  expect(parseMonthParam(undefined, now)).toEqual(new Date(2026, 2, 1));
});

test("parseMonthParam uses a valid YYYY-MM param instead of the current month", () => {
  const now = new Date("2026-03-15");

  expect(parseMonthParam("2026-01", now)).toEqual(new Date(2026, 0, 1));
});

test("parseMonthParam falls back to the current month on a malformed param", () => {
  const now = new Date("2026-03-15");

  expect(parseMonthParam("not-a-month", now)).toEqual(new Date(2026, 2, 1));
  expect(parseMonthParam("2026-13", now)).toEqual(new Date(2026, 2, 1));
});

test("formatMonthParam renders as YYYY-MM, zero-padded", () => {
  expect(formatMonthParam(new Date(2026, 0, 1))).toBe("2026-01");
  expect(formatMonthParam(new Date(2026, 10, 1))).toBe("2026-11");
});

test("addMonths steps across a year boundary in both directions", () => {
  expect(addMonths(new Date(2026, 0, 1), -1)).toEqual(new Date(2025, 11, 1));
  expect(addMonths(new Date(2026, 11, 1), 1)).toEqual(new Date(2027, 0, 1));
});
