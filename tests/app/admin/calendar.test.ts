// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const bookingFindManyMock = vi.fn();
const checkpointFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    booking: { findMany: bookingFindManyMock },
    checkpoint: { findMany: checkpointFindManyMock },
  },
}));

const { default: Page } = await import("@/app/(portal)/admin/calendar/page");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-20"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

test("defaults to the real current month and plots every booking's start date and every pending checkpoint's scheduled time", async () => {
  bookingFindManyMock.mockResolvedValue([
    { id: "b1", destination: "Bali", startDate: new Date("2026-01-15") },
  ]);
  checkpointFindManyMock.mockResolvedValue([
    { id: "c1", taskDescription: "Pickup", scheduledTime: new Date("2026-01-16") },
  ]);

  render(await Page({ searchParams: {} }));

  expect(screen.getByText(/Bali/)).toBeInTheDocument();
  expect(screen.getByText(/Pickup/)).toBeInTheDocument();
  expect(checkpointFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: expect.objectContaining({ isCompleted: false }) })
  );
});

test("navigates to a different month via ?month=YYYY-MM, regardless of the real current month", async () => {
  bookingFindManyMock.mockResolvedValue([
    { id: "b1", destination: "Maldives", startDate: new Date("2026-05-10") },
  ]);
  checkpointFindManyMock.mockResolvedValue([]);

  render(await Page({ searchParams: { month: "2026-05" } }));

  expect(screen.getByText(/Maldives/)).toBeInTheDocument();
});

test("excludes checkpoints belonging to a soft-deleted booking", async () => {
  bookingFindManyMock.mockResolvedValue([]);
  checkpointFindManyMock.mockResolvedValue([]);

  await Page({ searchParams: {} });

  expect(checkpointFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ booking: { deletedAt: null } }),
    })
  );
});

test("renders Prev/Next navigation links around the displayed month", async () => {
  bookingFindManyMock.mockResolvedValue([]);
  checkpointFindManyMock.mockResolvedValue([]);

  render(await Page({ searchParams: {} }));

  expect(screen.getByRole("link", { name: /prev/i })).toHaveAttribute(
    "href",
    expect.stringContaining("month=2025-12")
  );
  expect(screen.getByRole("link", { name: /next/i })).toHaveAttribute(
    "href",
    expect.stringContaining("month=2026-02")
  );
});
