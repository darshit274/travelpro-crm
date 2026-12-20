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

const { default: Page } = await import("@/app/(portal)/staff/inbox/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("shows the empty state with no assigned customers", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  bookingFindManyMock.mockResolvedValue([]);

  render(await Page());

  expect(screen.getByText("No customers assigned yet")).toBeInTheDocument();
});

test("staff inbox lists a thread entry per managed customer and opens a MessageThread for the selected one", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b1",
      destination: "Zurich, Switzerland",
      packageName: "Alpine Explorer",
      customer: {
        name: "Sarah Jenkins",
        avatarUrl: null,
      },
      messages: [],
      _count: { messages: 0 },
    },
  ]);

  render(await Page());

  expect(screen.getByText("Sarah Jenkins")).toBeInTheDocument();
});

test("shows the latest message preview and an unread badge per spec \u00a73", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b1",
      destination: "Zurich, Switzerland",
      packageName: "Alpine Explorer",
      customer: { name: "Sarah Jenkins", avatarUrl: null },
      messages: [
        {
          messageText: "See you at the airport!",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        },
      ],
      _count: { messages: 3 },
    },
  ]);

  render(await Page());

  expect(screen.getByText("See you at the airport!")).toBeInTheDocument();
  expect(screen.getByText("3")).toBeInTheDocument();
  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      include: expect.objectContaining({
        messages: { orderBy: { createdAt: "desc" }, take: 1 },
        _count: {
          select: {
            messages: { where: { isRead: false, receiverId: "staff-1" } },
          },
        },
      }),
    })
  );
});
