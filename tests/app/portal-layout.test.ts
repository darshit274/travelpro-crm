// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { navConfig } from "@/config/nav";

const ROLE_HOME_PATH = { admin: "/admin/overview", staff: "/staff/my-trips", customer: "/customer/my-trip" };

vi.mock("next/navigation", () => ({
  usePathname: () => "/staff/my-trips",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const getUserMock = vi.fn(async () => ({ data: { user: { id: "staff-1", email: "staff@example.com" } } }));
const createServerSupabaseClientMock = vi.fn(async () => ({ auth: { getUser: getUserMock } }));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: createServerSupabaseClientMock,
}));

const getSessionRoleMock = vi.fn();
vi.mock("@/lib/auth/roles", () => ({
  getSessionRole: getSessionRoleMock,
}));

const profileFindUniqueMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: profileFindUniqueMock } },
}));

const { default: PortalLayout } = await import("@/app/(portal)/layout");

afterEach(() => vi.clearAllMocks());

test("staff nav includes Team Overview only when staffRank is senior", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  profileFindUniqueMock.mockResolvedValue({ name: "Elena", avatarUrl: null, staffRank: "senior" });
  render(await PortalLayout({ children: null }));
  expect(screen.getByText("Team Overview")).toBeInTheDocument();
});

test("staff nav omits Team Overview for a junior staff member", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  profileFindUniqueMock.mockResolvedValue({ name: "Marco", avatarUrl: null, staffRank: "junior" });
  render(await PortalLayout({ children: null }));
  expect(screen.queryByText("Team Overview")).not.toBeInTheDocument();
});

test("each role's nav labels match the spec exactly", () => {
  expect(navConfig.admin.pages.map(p => p.label)).toEqual([
    "Overview", "All Ongoing Trips", "Customers & Bookings", "Trip Managers (Staff)", "Revenue & Reports", "Calendar", "Activity Log", "Trash",
  ]);
  expect(navConfig.staff.pages.map(p => p.label)).toEqual([
    "My Assigned Trips", "Today's Checkpoints", "Customer Inbox", "Vouchers & Tickets", "Calendar",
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
