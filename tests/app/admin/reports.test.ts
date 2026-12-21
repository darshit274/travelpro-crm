// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const bookingFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    booking: {
      findMany: bookingFindManyMock,
    },
  },
}));

const { default: Page } = await import("@/app/(portal)/admin/reports/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("YTD revenue and average booking value only count Paid in Full and Partially Paid bookings", async () => {
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b1",
      totalPrice: "1000.00",
      paymentStatus: "Paid in Full",
      destination: "Bali",
      createdAt: new Date("2026-01-05"),
      customerId: "c1",
    },
    {
      id: "b2",
      totalPrice: "2000.00",
      paymentStatus: "Partially Paid",
      destination: "Swiss Alps",
      createdAt: new Date("2026-02-10"),
      customerId: "c2",
    },
    {
      id: "b3",
      totalPrice: "3000.00",
      paymentStatus: "Pending",
      destination: "Maldives",
      createdAt: new Date("2026-03-15"),
      customerId: "c1",
    },
  ]);

  const page = await Page({ searchParams: {} });
  render(page);

  expect(screen.getByText("$3,000")).toBeInTheDocument(); // YTD Revenue (1000 + 2000, excluding the Pending booking)
  expect(screen.getByText("$1,500")).toBeInTheDocument(); // Average Booking Value (3000 / 2 counted bookings)
  expect(screen.getByText("Bali")).toBeInTheDocument();
  expect(screen.getByText("Swiss Alps")).toBeInTheDocument();
  // Maldives' only booking is Pending, so it is excluded from Top Destinations' revenue totals.
  expect(screen.queryByText("Maldives")).not.toBeInTheDocument();
  expect(screen.getByText("Export CSV")).toBeInTheDocument();
});

test("filters the revenue figures to bookings created within ?from/?to, including the whole `to` day", async () => {
  bookingFindManyMock.mockResolvedValue([]);

  await Page({ searchParams: { from: "2026-01-01", to: "2026-06-30" } });

  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        createdAt: { gte: new Date("2026-01-01"), lt: new Date("2026-07-01") },
      }),
    })
  );
});

test("does not crash on an invalid ?from/?to and falls back to no date filter", async () => {
  bookingFindManyMock.mockResolvedValue([]);

  await expect(
    Page({ searchParams: { from: "not-a-date", to: "2026-06-30" } })
  ).resolves.toBeDefined();

  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: {} })
  );
});

test("renders $0 with zero bookings, not NaN", async () => {
  bookingFindManyMock.mockResolvedValue([]);

  const page = await Page({ searchParams: {} });
  render(page);

  expect(screen.getAllByText("$0").length).toBeGreaterThan(0);
  expect(screen.getByText("0%")).toBeInTheDocument(); // Repeat Traveler Rate
  expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
});
