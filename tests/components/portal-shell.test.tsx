// @vitest-environment jsdom
import { expect, test, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { PortalShell } from "@/components/portal-shell";
import { navConfig } from "@/config/nav";

let mockPathname = "/admin/overview";
let mockSearchParams = new URLSearchParams();
const routerPushMock = vi.fn();
const routerReplaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: routerPushMock, replace: routerReplaceMock }),
  useSearchParams: () => mockSearchParams,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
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

test("renders a passed userAvatarUrl as the footer's <img> src", () => {
  render(
    <PortalShell
      badge="Admin Portal"
      pages={navConfig.admin.pages}
      userName="Alex Morgan"
      userAvatarUrl="https://i.pravatar.cc/100?u=alex%40travelpro.demo"
      userRole="admin"
    >
      {null}
    </PortalShell>,
  );
  const avatarImg = screen.getByAltText("Alex Morgan") as HTMLImageElement;
  expect(avatarImg.tagName).toBe("IMG");
  expect(avatarImg.src).toBe("https://i.pravatar.cc/100?u=alex%40travelpro.demo");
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

test("typing in the search box debounces and replaces (not pushes) with an updated q param, preserving status", () => {
  vi.useFakeTimers();
  mockPathname = "/admin/trips";
  mockSearchParams = new URLSearchParams("status=Upcoming");
  render(
    <PortalShell badge="Admin Portal" pages={navConfig.admin.pages} userName="Alex Morgan" userRole="admin">
      {null}
    </PortalShell>,
  );

  const input = screen.getByPlaceholderText("Search bookings, customers...");
  fireEvent.change(input, { target: { value: "Sarah" } });

  // The URL isn't touched until the debounce settles.
  expect(routerPushMock).not.toHaveBeenCalled();
  expect(routerReplaceMock).not.toHaveBeenCalled();

  act(() => {
    vi.advanceTimersByTime(300);
  });

  expect(routerPushMock).not.toHaveBeenCalled();
  expect(routerReplaceMock).toHaveBeenCalledTimes(1);
  const replacedUrl = routerReplaceMock.mock.calls[0][0] as string;
  expect(replacedUrl.startsWith("/admin/trips?")).toBe(true);
  const params = new URLSearchParams(replacedUrl.split("?")[1]);
  expect(params.get("q")).toBe("Sarah");
  expect(params.get("status")).toBe("Upcoming");
});

test("typing quickly keeps the input's displayed value correct and debounces a single URL update with the full final query", () => {
  vi.useFakeTimers();
  mockPathname = "/admin/trips";
  // `useSearchParams` stays at this same, "stale" value for the whole
  // test — nothing in this test ever reassigns `mockSearchParams` — which
  // mirrors real Next.js behavior where `useSearchParams` doesn't reflect
  // a `router.replace` call until its transition resolves server-side.
  mockSearchParams = new URLSearchParams();
  render(
    <PortalShell badge="Admin Portal" pages={navConfig.admin.pages} userName="Alex Morgan" userRole="admin">
      {null}
    </PortalShell>,
  );

  const input = screen.getByPlaceholderText("Search bookings, customers...") as HTMLInputElement;

  // Type "bali" one keystroke at a time, with gaps shorter than the debounce
  // window, so no URL update fires between keystrokes and `searchParams`
  // never catches up mid-typing.
  fireEvent.change(input, { target: { value: "b" } });
  act(() => {
    vi.advanceTimersByTime(50);
  });
  fireEvent.change(input, { target: { value: "ba" } });
  act(() => {
    vi.advanceTimersByTime(50);
  });
  fireEvent.change(input, { target: { value: "bal" } });
  act(() => {
    vi.advanceTimersByTime(50);
  });
  fireEvent.change(input, { target: { value: "bali" } });

  // The input's own displayed value must reflect every keystroke exactly —
  // it must not get reset/corrupted by the stale `searchParams` value.
  expect(input.value).toBe("bali");
  expect(routerReplaceMock).not.toHaveBeenCalled();

  act(() => {
    vi.advanceTimersByTime(300);
  });

  // Settles to exactly one `replace` call (never `push`), with the full,
  // correct final query — not a partial keystroke like "b" or "bal".
  expect(routerPushMock).not.toHaveBeenCalled();
  expect(routerReplaceMock).toHaveBeenCalledTimes(1);
  const replacedUrl = routerReplaceMock.mock.calls[0][0] as string;
  const params = new URLSearchParams(replacedUrl.split("?")[1]);
  expect(params.get("q")).toBe("bali");
});
