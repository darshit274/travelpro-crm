import { expect, test } from "vitest";
import { accountSearchFilter } from "@/lib/admin/booking-search";

test("accountSearchFilter matches name or email (renamed from customerSearchFilter)", () => {
  expect(accountSearchFilter("sarah")).toEqual({
    OR: [
      { name: { contains: "sarah", mode: "insensitive" } },
      { email: { contains: "sarah", mode: "insensitive" } },
    ],
  });
});
