// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const routerRefreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefreshMock }),
}));

const bookingFindManyMock = vi.fn();
const bookingCountMock = vi.fn();
const bookingAggregateMock = vi.fn();
const userFindManyMock = vi.fn();
const checkpointCountMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    booking: {
      findMany: bookingFindManyMock,
      count: bookingCountMock,
      aggregate: bookingAggregateMock,
    },
    user: { findMany: userFindManyMock },
    checkpoint: { count: checkpointCountMock },
  },
}));

const { default: Page } = await import("@/app/(portal)/admin/overview/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("renders KPI values computed from real booking/checkpoint data", async () => {
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b1",
      bookingCode: "TP-1",
      customer: {
        id: "c1",
        name: "Sarah Jenkins",
        accountStatus: "active",
      },
      manager: { id: "m1", name: "Elena Rostova" },
      destination: "Bali",
      packageName: "Luxury Escape",
      startDate: new Date("2026-01-10"),
      endDate: new Date("2026-01-17"),
      guests: "2 Adults",
      totalPrice: "7987.00",
      paymentStatus: "Paid in Full",
      tripStatus: "In Progress",
      createdAt: new Date("2026-01-01"),
    },
  ]);
  bookingCountMock.mockResolvedValue(3);
  bookingAggregateMock.mockResolvedValue({ _sum: { totalPrice: "224500.00" } });
  userFindManyMock.mockResolvedValue([
    {
      id: "s1",
      name: "Elena Rostova",
      region: "Europe",
      capacity: 5,
      _count: { bookingsAsManager: 2 },
    },
    {
      id: "s2",
      name: "Marcus Lee",
      region: null,
      capacity: 4,
      _count: { bookingsAsManager: 1 },
    },
  ]);
  checkpointCountMock.mockResolvedValue(1);

  const page = await Page({ searchParams: {} });
  render(page);

  expect(screen.getByText("3")).toBeInTheDocument(); // Live Ongoing Trips
  expect(screen.getByText("$224,500")).toBeInTheDocument(); // Total Bookings Value
  expect(screen.getByText("2 Staff")).toBeInTheDocument(); // Active Trip Managers
  expect(screen.getByText("1 Pending")).toBeInTheDocument(); // Urgent Checkpoints
  expect(screen.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(screen.getByText("Marcus Lee")).toBeInTheDocument();
  expect(screen.getByText("Unassigned")).toBeInTheDocument(); // Marcus Lee's null region
  expect(screen.getByText("2/5 trips")).toBeInTheDocument();
});

test("renders $0 and empty states with zero bookings", async () => {
  bookingFindManyMock.mockResolvedValue([]);
  bookingCountMock.mockResolvedValue(0);
  bookingAggregateMock.mockResolvedValue({ _sum: { totalPrice: null } });
  userFindManyMock.mockResolvedValue([]);
  checkpointCountMock.mockResolvedValue(0);

  const page = await Page({ searchParams: {} });
  render(page);

  expect(screen.getByText("$0")).toBeInTheDocument();
  expect(screen.getByText("0 Staff")).toBeInTheDocument();
  expect(screen.getByText("0 Pending")).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
});

test("excludes a soft-deleted booking from a manager's workload count", async () => {
  bookingFindManyMock.mockResolvedValue([]);
  bookingCountMock.mockResolvedValue(0);
  bookingAggregateMock.mockResolvedValue({ _sum: { totalPrice: null } });
  userFindManyMock.mockResolvedValue([]);
  checkpointCountMock.mockResolvedValue(0);

  await Page({ searchParams: {} });

  expect(userFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      include: {
        _count: { select: { bookingsAsManager: { where: { deletedAt: null } } } },
      },
    })
  );
});

test("excludes checkpoints on a soft-deleted booking from the urgent-checkpoints count", async () => {
  bookingFindManyMock.mockResolvedValue([]);
  bookingCountMock.mockResolvedValue(0);
  bookingAggregateMock.mockResolvedValue({ _sum: { totalPrice: null } });
  userFindManyMock.mockResolvedValue([]);
  checkpointCountMock.mockResolvedValue(0);

  await Page({ searchParams: {} });

  expect(checkpointCountMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ booking: { deletedAt: null } }),
    })
  );
});

test("passes no where filter to findMany when q is empty or whitespace-only", async () => {
  bookingFindManyMock.mockResolvedValue([]);
  bookingCountMock.mockResolvedValue(0);
  bookingAggregateMock.mockResolvedValue({ _sum: { totalPrice: null } });
  userFindManyMock.mockResolvedValue([]);
  checkpointCountMock.mockResolvedValue(0);

  await Page({ searchParams: { q: "   " } });

  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: undefined }),
  );
});

test("passes an OR search filter to findMany when q is present", async () => {
  bookingFindManyMock.mockResolvedValue([]);
  bookingCountMock.mockResolvedValue(0);
  bookingAggregateMock.mockResolvedValue({ _sum: { totalPrice: null } });
  userFindManyMock.mockResolvedValue([]);
  checkpointCountMock.mockResolvedValue(0);

  await Page({ searchParams: { q: " Sarah " } });

  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        OR: [
          { customer: { name: { contains: "Sarah", mode: "insensitive" } } },
          { destination: { contains: "Sarah", mode: "insensitive" } },
          { bookingCode: { contains: "Sarah", mode: "insensitive" } },
        ],
      },
    }),
  );
});

test("a q matching no booking renders an empty state, not a crash", async () => {
  bookingFindManyMock.mockResolvedValue([]);
  bookingCountMock.mockResolvedValue(0);
  bookingAggregateMock.mockResolvedValue({ _sum: { totalPrice: null } });
  userFindManyMock.mockResolvedValue([]);
  checkpointCountMock.mockResolvedValue(0);

  const page = await Page({ searchParams: { q: "nonexistent" } });
  render(page);

  expect(screen.getByText("No trips match your current filter.")).toBeInTheDocument();
});
