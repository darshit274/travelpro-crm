// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

const routerRefreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefreshMock }),
}));

const bookingFindManyMock = vi.fn();
const userFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    booking: { findMany: bookingFindManyMock },
    user: { findMany: userFindManyMock },
  },
}));

const { default: Page } = await import("@/app/(portal)/admin/trips/page");

const inProgressBooking = {
  id: "b1",
  bookingCode: "TP-1",
  customer: { name: "Sarah Jenkins", accountStatus: "active" },
  manager: null,
  destination: "Bali",
  packageName: "Luxury Escape",
  startDate: new Date("2026-01-10"),
  endDate: new Date("2026-01-17"),
  tripStatus: "In Progress",
  paymentStatus: "Paid in Full",
};

const upcomingBooking = {
  id: "b2",
  bookingCode: "TP-2",
  customer: { name: "Marcus Lee", accountStatus: "active" },
  manager: null,
  destination: "Tokyo",
  packageName: "City Explorer",
  startDate: new Date("2026-03-01"),
  endDate: new Date("2026-03-10"),
  tripStatus: "Upcoming",
  paymentStatus: "Unpaid",
};

afterEach(() => {
  vi.clearAllMocks();
  cleanup();
});

test("shows all bookings when no status filter is applied, and only matching ones when one is", async () => {
  userFindManyMock.mockResolvedValue([]);
  bookingFindManyMock.mockResolvedValue([inProgressBooking, upcomingBooking]);

  const allPage = await Page({ searchParams: {} });
  const all = render(allPage);

  expect(all.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(all.getByText("Marcus Lee")).toBeInTheDocument();
  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: undefined })
  );

  cleanup();
  vi.clearAllMocks();
  userFindManyMock.mockResolvedValue([]);
  bookingFindManyMock.mockResolvedValue([upcomingBooking]);

  const filteredPage = await Page({ searchParams: { status: "Upcoming" } });
  const filtered = render(filteredPage);

  expect(filtered.getByText("Marcus Lee")).toBeInTheDocument();
  expect(filtered.queryByText("Sarah Jenkins")).not.toBeInTheDocument();
  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: { tripStatus: "Upcoming" } })
  );
});

test("an empty or whitespace-only q shows the full unfiltered list", async () => {
  userFindManyMock.mockResolvedValue([]);
  bookingFindManyMock.mockResolvedValue([inProgressBooking, upcomingBooking]);

  const page = await Page({ searchParams: { q: "   " } });
  const result = render(page);

  expect(result.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(result.getByText("Marcus Lee")).toBeInTheDocument();
  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: undefined })
  );
});

test("a q matching one booking's customer name returns only that booking", async () => {
  userFindManyMock.mockResolvedValue([]);
  bookingFindManyMock.mockResolvedValue([inProgressBooking]);

  const page = await Page({ searchParams: { q: "Sarah" } });
  const result = render(page);

  expect(result.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(result.queryByText("Marcus Lee")).not.toBeInTheDocument();
  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        OR: [
          { customer: { name: { contains: "Sarah", mode: "insensitive" } } },
          { destination: { contains: "Sarah", mode: "insensitive" } },
          { bookingCode: { contains: "Sarah", mode: "insensitive" } },
        ],
      },
    })
  );
});

test("a q matching nothing shows an empty state, not a crash", async () => {
  userFindManyMock.mockResolvedValue([]);
  bookingFindManyMock.mockResolvedValue([]);

  const page = await Page({ searchParams: { q: "nonexistent" } });
  const result = render(page);

  expect(result.getByText("No trips match your current filter.")).toBeInTheDocument();
});

test("a repeated q param (array value) does not throw and falls back to the unfiltered list", async () => {
  userFindManyMock.mockResolvedValue([]);
  bookingFindManyMock.mockResolvedValue([inProgressBooking, upcomingBooking]);

  const page = await Page({ searchParams: { q: ["a", "b"] } });
  const result = render(page);

  expect(result.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(result.getByText("Marcus Lee")).toBeInTheDocument();
  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: undefined })
  );
});

test("status filter chip hrefs preserve the current q param", async () => {
  userFindManyMock.mockResolvedValue([]);
  bookingFindManyMock.mockResolvedValue([upcomingBooking]);

  const page = await Page({ searchParams: { q: "Marcus" } });
  const { container } = render(page);

  const upcomingChip = Array.from(container.querySelectorAll("a")).find(
    (link) => link.textContent === "Upcoming"
  );
  expect(upcomingChip?.getAttribute("href")).toBe(
    "/admin/trips?status=Upcoming&q=Marcus"
  );

  const allChip = Array.from(container.querySelectorAll("a")).find(
    (link) => link.textContent === "All"
  );
  expect(allChip?.getAttribute("href")).toBe("/admin/trips?q=Marcus");
});

test("combines status and q filters via AND when both are present", async () => {
  userFindManyMock.mockResolvedValue([]);
  bookingFindManyMock.mockResolvedValue([upcomingBooking]);

  await Page({ searchParams: { status: "Upcoming", q: "Marcus" } });

  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        AND: [
          { tripStatus: "Upcoming" },
          {
            OR: [
              { customer: { name: { contains: "Marcus", mode: "insensitive" } } },
              { destination: { contains: "Marcus", mode: "insensitive" } },
              { bookingCode: { contains: "Marcus", mode: "insensitive" } },
            ],
          },
        ],
      },
    })
  );
});
