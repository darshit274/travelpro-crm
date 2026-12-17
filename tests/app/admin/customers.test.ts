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

const { default: Page } = await import("@/app/(portal)/admin/customers/page");

const sarahBooking = {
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

const marcusBooking = {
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

test("shows all bookings when q is empty, whitespace-only, or absent", async () => {
  userFindManyMock.mockResolvedValue([]);
  bookingFindManyMock.mockResolvedValue([sarahBooking, marcusBooking]);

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
  bookingFindManyMock.mockResolvedValue([sarahBooking]);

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

  expect(result.getByText("No customer bookings yet.")).toBeInTheDocument();
});
