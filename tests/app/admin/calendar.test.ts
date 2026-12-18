// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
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

afterEach(() => {
  vi.clearAllMocks();
});

test("plots every booking's start date and every pending checkpoint's scheduled time", async () => {
  bookingFindManyMock.mockResolvedValue([
    { id: "b1", destination: "Bali", startDate: new Date("2026-01-15") },
  ]);
  checkpointFindManyMock.mockResolvedValue([
    { id: "c1", taskDescription: "Pickup", scheduledTime: new Date("2026-01-16") },
  ]);

  render(await Page());

  expect(screen.getByText(/Bali/)).toBeInTheDocument();
  expect(screen.getByText(/Pickup/)).toBeInTheDocument();
  expect(checkpointFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: expect.objectContaining({ isCompleted: false }) })
  );
});
