// @vitest-environment jsdom
import { expect, test, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { PortalShell } from "@/components/portal-shell";
import { navConfig } from "@/config/nav";

let mockPathname = "/admin/overview";
let mockSearchParams = new URLSearchParams();
const routerPushMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: routerPushMock }),
  useSearchParams: () => mockSearchParams,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mockPathname = "/admin/overview";
  mockSearchParams = new URLSearchParams();
});

test("renders an icon and the label for each nav page", () => {
  render(
    <PortalShell badge="Admin Portal" pages={navConfig.admin.pages} userName="Alex Morgan" userRole="admin">
      {null}
    </PortalShell>,
  );
  expect(screen.getByText("All Ongoing Trips")).not.toBeNull();
  expect(document.querySelectorAll("nav svg").length).toBe(navConfig.admin.pages.length);
});

test("renders the user's initial when no avatarUrl is passed", () => {
  render(
    <PortalShell badge="Admin Portal" pages={navConfig.admin.pages} userName="Alex Morgan" userRole="admin">
      {null}
    </PortalShell>,
  );
  expect(screen.getByText("A")).not.toBeNull();
});

test.each(["/admin/overview", "/admin/trips", "/admin/customers"])(
  "renders the search box on %s",
  (pathname) => {
    mockPathname = pathname;
    render(
      <PortalShell badge="Admin Portal" pages={navConfig.admin.pages} userName="Alex Morgan" userRole="admin">
        {null}
      </PortalShell>,
    );
    expect(screen.getByPlaceholderText("Search bookings, customers...")).toBeInTheDocument();
  },
);

test.each([
  "/admin/staff",
  "/admin/reports",
  "/staff/my-trips",
  "/customer/my-trip",
])("does not render the search box on %s", (pathname) => {
  mockPathname = pathname;
  render(
    <PortalShell badge="Admin Portal" pages={navConfig.admin.pages} userName="Alex Morgan" userRole="admin">
      {null}
    </PortalShell>,
  );
  expect(screen.queryByPlaceholderText("Search bookings, customers...")).not.toBeInTheDocument();
});

test("typing in the search box navigates with an updated q param, preserving status", () => {
  mockPathname = "/admin/trips";
  mockSearchParams = new URLSearchParams("status=Upcoming");
  render(
    <PortalShell badge="Admin Portal" pages={navConfig.admin.pages} userName="Alex Morgan" userRole="admin">
      {null}
    </PortalShell>,
  );

  const input = screen.getByPlaceholderText("Search bookings, customers...");
  fireEvent.change(input, { target: { value: "Sarah" } });

  expect(routerPushMock).toHaveBeenCalledTimes(1);
  const pushedUrl = routerPushMock.mock.calls[0][0] as string;
  expect(pushedUrl.startsWith("/admin/trips?")).toBe(true);
  const params = new URLSearchParams(pushedUrl.split("?")[1]);
  expect(params.get("q")).toBe("Sarah");
  expect(params.get("status")).toBe("Upcoming");
});
