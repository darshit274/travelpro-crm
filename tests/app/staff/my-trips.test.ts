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

const { default: Page } = await import("@/app/(portal)/staff/my-trips/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("shows the empty state when this staff member has no assigned trips", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  bookingFindManyMock.mockResolvedValue([]);

  render(await Page());

  expect(screen.getByText("No trips assigned yet")).toBeInTheDocument();
});

test("renders one card per assigned booking with its customer and price", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b1",
      destination: "Zurich, Switzerland",
      packageName: "Alpine Explorer",
      tripStatus: "Boarding Soon",
      startDate: new Date("2026-01-01"),
      endDate: new Date("2026-01-08"),
      totalPrice: "4200.00",
      customer: { name: "Sarah Jenkins", avatarUrl: null },
    },
  ]);

  render(await Page());

  expect(screen.getByText("Zurich, Switzerland")).toBeInTheDocument();
  expect(screen.getByText(/Sarah Jenkins/)).toBeInTheDocument();
  expect(screen.getByText("$4,200.00")).toBeInTheDocument();
});
