// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const getSessionUserIdMock = vi.fn();
vi.mock("@/lib/auth/session", () => ({
  getSessionUserId: getSessionUserIdMock,
}));

const bookingFindManyMock = vi.fn();
const checkpointFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    booking: { findMany: bookingFindManyMock },
    checkpoint: { findMany: checkpointFindManyMock },
  },
}));

const { default: Page } = await import("@/app/(portal)/staff/calendar/page");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-20"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

test("defaults to the real current month and plots only this staff member's own bookings and checkpoints", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  bookingFindManyMock.mockResolvedValue([
    { id: "b1", destination: "Zurich", startDate: new Date("2026-01-16") },
  ]);
  checkpointFindManyMock.mockResolvedValue([]);

  render(await Page({ searchParams: {} }));

  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: { managerId: "staff-1" } })
  );
  expect(checkpointFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { staffId: "staff-1", isCompleted: false, booking: { deletedAt: null } },
    })
  );
  expect(screen.getByText(/Zurich/)).toBeInTheDocument();
});

test("navigates to a different month via ?month=YYYY-MM, regardless of the real current month", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  bookingFindManyMock.mockResolvedValue([
    { id: "b1", destination: "Maldives", startDate: new Date("2026-05-10") },
  ]);
  checkpointFindManyMock.mockResolvedValue([]);

  render(await Page({ searchParams: { month: "2026-05" } }));

  expect(screen.getByText(/Maldives/)).toBeInTheDocument();
});

test("excludes checkpoints belonging to a soft-deleted booking", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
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
  getSessionUserIdMock.mockResolvedValue("staff-1");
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
