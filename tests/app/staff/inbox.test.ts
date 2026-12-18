// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const getSessionUserIdMock = vi.fn();
vi.mock("@/lib/auth/session", () => ({
  getSessionUserId: getSessionUserIdMock,
}));

const bookingFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { booking: { findMany: bookingFindManyMock } },
}));

const { default: Page } = await import("@/app/(portal)/staff/inbox/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("shows the empty state with no assigned customers", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  bookingFindManyMock.mockResolvedValue([]);

  render(await Page());

  expect(screen.getByText("No customers assigned yet")).toBeInTheDocument();
});

test("renders a contact card per booking with mailto/tel links", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b1",
      destination: "Zurich, Switzerland",
      packageName: "Alpine Explorer",
      customer: {
        name: "Sarah Jenkins",
        avatarUrl: null,
        email: "customer@travelpro.demo",
        phone: "+1 555 0100",
      },
    },
  ]);

  render(await Page());

  expect(screen.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: /customer@travelpro.demo/ })
  ).toHaveAttribute("href", "mailto:customer@travelpro.demo");
  expect(screen.getByRole("link", { name: /\+1 555 0100/ })).toHaveAttribute(
    "href",
    "tel:+1 555 0100"
  );
});
