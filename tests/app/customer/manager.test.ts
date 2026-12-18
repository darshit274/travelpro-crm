// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const getCustomerUserIdMock = vi.fn();
vi.mock("@/lib/customer/session", () => ({
  getCustomerUserId: getCustomerUserIdMock,
}));

const bookingFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { booking: { findMany: bookingFindManyMock } },
}));

const { default: Page } = await import("@/app/(portal)/customer/manager/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("shows the empty state when no booking has a manager assigned", async () => {
  getCustomerUserIdMock.mockResolvedValue("user-1");
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b1",
      destination: "Bali, Indonesia",
      tripStatus: "Upcoming",
      startDate: new Date("2026-06-01"),
      manager: null,
    },
  ]);

  render(await Page());

  expect(screen.getByText("No trip manager assigned yet")).toBeInTheDocument();
});

test("renders the active booking's manager with mailto/tel contact links", async () => {
  getCustomerUserIdMock.mockResolvedValue("user-1");
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b1",
      destination: "Zurich, Switzerland",
      tripStatus: "Boarding Soon",
      startDate: new Date("2026-01-01"),
      manager: {
        name: "Elena Rostova",
        avatarUrl: null,
        email: "staff@travelpro.demo",
        phone: "+1 555 0100",
      },
    },
  ]);

  render(await Page());

  expect(screen.getByText("Elena Rostova")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "staff@travelpro.demo" })).toHaveAttribute(
    "href",
    "mailto:staff@travelpro.demo"
  );
  expect(screen.getByRole("link", { name: "+1 555 0100" })).toHaveAttribute(
    "href",
    "tel:+1 555 0100"
  );
});
