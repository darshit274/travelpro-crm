import { expect, test } from "vitest";
import { buildCreatedAtFilter } from "@/lib/admin/date-range";

test("returns no filter when either from or to is missing", () => {
  expect(buildCreatedAtFilter(undefined, "2026-01-31")).toEqual({});
  expect(buildCreatedAtFilter("2026-01-01", undefined)).toEqual({});
  expect(buildCreatedAtFilter(null, null)).toEqual({});
});

test("returns no filter when either date string is invalid, instead of throwing", () => {
  expect(buildCreatedAtFilter("not-a-date", "2026-01-31")).toEqual({});
  expect(buildCreatedAtFilter("2026-01-01", "also-not-a-date")).toEqual({});
});

test("includes the entire `to` day via an exclusive lt bound on the day after", () => {
  const filter = buildCreatedAtFilter("2026-01-01", "2026-01-31");

  expect(filter).toEqual({
    createdAt: {
      gte: new Date("2026-01-01"),
      lt: new Date("2026-02-01"),
    },
  });
});
