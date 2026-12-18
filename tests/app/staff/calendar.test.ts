// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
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

afterEach(() => {
  vi.clearAllMocks();
});

test("plots only this staff member's own bookings and checkpoints", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  bookingFindManyMock.mockResolvedValue([
    { id: "b1", destination: "Zurich", startDate: new Date("2026-01-16") },
  ]);
  checkpointFindManyMock.mockResolvedValue([]);

  render(await Page());

  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: { managerId: "staff-1" } })
  );
  expect(checkpointFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: { staffId: "staff-1", isCompleted: false } })
  );
  expect(screen.getByText(/Zurich/)).toBeInTheDocument();
});
