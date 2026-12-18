import { navConfig } from "@/config/nav";
import { ROLE_HOME_PATH } from "@/lib/auth/roles";

test("each role's nav labels match the spec exactly", () => {
  expect(navConfig.admin.pages.map(p => p.label)).toEqual([
    "Overview", "All Ongoing Trips", "Customers & Bookings", "Trip Managers (Staff)", "Revenue & Reports", "Activity Log", "Trash",
  ]);
  expect(navConfig.staff.pages.map(p => p.label)).toEqual([
    "My Assigned Trips", "Today's Checkpoints", "Customer Inbox", "Vouchers & Tickets",
  ]);
  expect(navConfig.customer.pages.map(p => p.label)).toEqual([
    "My Active Trip", "Daily Itinerary", "Tickets & Vouchers", "My Trip Manager",
  ]);
});

test("each role's first nav page href matches ROLE_HOME_PATH", () => {
  (["admin", "staff", "customer"] as const).forEach((role) => {
    expect(navConfig[role].pages[0].href).toBe(ROLE_HOME_PATH[role]);
  });
});
