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

const { default: Page } = await import("@/app/(portal)/customer/my-trip/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("shows the empty state when the customer has no bookings", async () => {
  getSessionUserIdMock.mockResolvedValue("user-1");
  bookingFindManyMock.mockResolvedValue([]);

  render(await Page());

  expect(screen.getByText("No trips yet")).toBeInTheDocument();
});

test("shows the empty state when there is no signed-in user", async () => {
  getSessionUserIdMock.mockResolvedValue(null);

  render(await Page());

  expect(screen.getByText("No trips yet")).toBeInTheDocument();
  expect(bookingFindManyMock).not.toHaveBeenCalled();
});

test("renders the In Progress trip ahead of Upcoming/Boarding Soon ones, with its manager and itinerary", async () => {
  getSessionUserIdMock.mockResolvedValue("user-1");
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b-upcoming",
      bookingCode: "TP-DEMO-2",
      destination: "Bali, Indonesia",
      packageName: "Tropical Getaway",
      startDate: new Date("2026-06-01"),
      endDate: new Date("2026-06-08"),
      guests: "2 Adults",
      totalPrice: "3100.00",
      paymentStatus: "Pending",
      tripStatus: "Upcoming",
      manager: { name: "Marco Dias", avatarUrl: null },
      itineraryItems: [],
      checkpoints: [],
      payments: [],
    },
    {
      id: "b-active",
      bookingCode: "TP-DEMO-3",
      destination: "New York City, USA",
      packageName: "City Lights Weekend",
      startDate: new Date("2026-01-01"),
      endDate: new Date("2026-01-06"),
      guests: "1 Adult",
      totalPrice: "1800.00",
      paymentStatus: "Partially Paid",
      tripStatus: "In Progress",
      manager: { name: "Priya Nair", avatarUrl: null },
      itineraryItems: [
        {
          id: "i1",
          dayNumber: 1,
          title: "Airport pickup",
          location: "JFK",
          dateTime: new Date("2026-01-01T10:00:00Z"),
          state: "done",
        },
      ],
      checkpoints: [
        {
          taskDescription: "Hotel check-in",
          scheduledTime: new Date(Date.now() + 40 * 60 * 1000),
        },
      ],
      payments: [],
    },
  ]);

  render(await Page());

  expect(screen.getByText("New York City, USA")).toBeInTheDocument();
  expect(screen.queryByText("Bali, Indonesia")).not.toBeInTheDocument();
  expect(screen.getByText("Priya Nair")).toBeInTheDocument();
  expect(screen.getByText("$1,800.00")).toBeInTheDocument();
  expect(screen.getByText("Airport pickup")).toBeInTheDocument();
  expect(screen.getByText(/Hotel check-in/)).toBeInTheDocument();
});

test("shows real payment history instead of just the paymentStatus label", async () => {
  getSessionUserIdMock.mockResolvedValue("user-1");
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b-active",
      bookingCode: "TP-DEMO-3",
      destination: "New York City, USA",
      packageName: "City Lights Weekend",
      startDate: new Date("2026-01-01"),
      endDate: new Date("2026-01-06"),
      guests: "1 Adult",
      totalPrice: "1800.00",
      paymentStatus: "Partially Paid",
      tripStatus: "In Progress",
      manager: null,
      itineraryItems: [],
      checkpoints: [],
      payments: [{ id: "p1", amount: "500.00", paidAt: new Date("2026-12-01") }],
    },
  ]);

  render(await Page());

  expect(screen.getByText("$500.00")).toBeInTheDocument();
});
