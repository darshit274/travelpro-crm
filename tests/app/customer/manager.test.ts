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

const getThreadMessagesMock = vi.fn();
vi.mock("@/app/(portal)/shared/messages-actions", () => ({
  getThreadMessages: (...args: unknown[]) => getThreadMessagesMock(...args),
  sendMessage: vi.fn(),
  markThreadRead: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createBrowserClient: () => ({
    channel: () => ({ on: () => ({ subscribe: vi.fn() }) }),
    removeChannel: vi.fn(),
  }),
}));

const { default: Page } = await import("@/app/(portal)/customer/manager/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("shows the empty state when no booking has a manager assigned", async () => {
  getSessionUserIdMock.mockResolvedValue("user-1");
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b1",
      destination: "Bali, Indonesia",
      tripStatus: "Upcoming",
      startDate: new Date("2026-06-01"),
      manager: null,
    },
  ]);

  render(await Page());

  expect(screen.getByText("No trip manager assigned yet")).toBeInTheDocument();
});

test("renders the active booking's manager with mailto/tel contact links", async () => {
  getSessionUserIdMock.mockResolvedValue("user-1");
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b1",
      destination: "Zurich, Switzerland",
      tripStatus: "Boarding Soon",
      startDate: new Date("2026-01-01"),
      manager: {
        name: "Elena Rostova",
        avatarUrl: null,
        email: "staff@travelpro.demo",
        phone: "+1 555 0100",
      },
    },
  ]);

  render(await Page());

  expect(screen.getByText("Elena Rostova")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "staff@travelpro.demo" })).toHaveAttribute(
    "href",
    "mailto:staff@travelpro.demo"
  );
  expect(screen.getByRole("link", { name: "+1 555 0100" })).toHaveAttribute(
    "href",
    "tel:+1 555 0100"
  );
});

test("customer manager page renders a MessageThread for the active booking", async () => {
  getSessionUserIdMock.mockResolvedValue("user-1");
  bookingFindManyMock.mockResolvedValue([
    {
      id: "b1",
      destination: "Zurich, Switzerland",
      tripStatus: "Boarding Soon",
      startDate: new Date("2026-01-01"),
      manager: {
        name: "Elena Rostova",
        avatarUrl: null,
        email: "staff@travelpro.demo",
        phone: "+1 555 0100",
      },
    },
  ]);
  getThreadMessagesMock.mockResolvedValue([]);

  render(await Page());

  expect(screen.getByRole("textbox")).toBeInTheDocument();
  expect(getThreadMessagesMock).toHaveBeenCalledWith("b1");
});
