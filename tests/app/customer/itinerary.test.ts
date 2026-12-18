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

const { default: Page } = await import("@/app/(portal)/customer/itinerary/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("shows the empty state when there is no itinerary data", async () => {
  getCustomerUserIdMock.mockResolvedValue("user-1");
  bookingFindManyMock.mockResolvedValue([]);

  render(await Page());

  expect(screen.getByText("No itinerary yet")).toBeInTheDocument();
});

test("renders one card per booking with its itinerary timeline", async () => {
  getCustomerUserIdMock.mockResolvedValue("user-1");
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b1",
      destination: "Zurich, Switzerland",
      packageName: "Alpine Explorer",
      tripStatus: "Boarding Soon",
      itineraryItems: [
        {
          id: "i1",
          dayNumber: 1,
          title: "Airport pickup & hotel check-in",
          location: "Zurich Airport",
          dateTime: new Date("2026-01-01T10:00:00Z"),
          state: "done",
        },
        {
          id: "i2",
          dayNumber: 2,
          title: "Jungfraujoch excursion",
          location: "Interlaken",
          dateTime: new Date("2026-01-02T10:00:00Z"),
          state: "active",
        },
      ],
    },
  ]);

  render(await Page());

  expect(screen.getByText("Zurich, Switzerland")).toBeInTheDocument();
  expect(screen.getByText("Airport pickup & hotel check-in")).toBeInTheDocument();
  expect(screen.getByText("Jungfraujoch excursion")).toBeInTheDocument();
});
