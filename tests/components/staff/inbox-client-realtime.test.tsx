// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const getThreadMessagesMock = vi.fn();
vi.mock("@/app/(portal)/shared/messages-actions", () => ({
  getThreadMessages: (...args: unknown[]) => getThreadMessagesMock(...args),
  sendMessage: vi.fn().mockResolvedValue({ success: true }),
  markThreadRead: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createBrowserClient: () => ({
    channel: () => ({ on: () => ({ subscribe: vi.fn() }) }),
    removeChannel: vi.fn(),
  }),
}));

const { InboxClient } = await import("@/components/staff/inbox-client");

const bookings = [
  { id: "b1", customerName: "Sarah Jenkins", customerAvatarUrl: null, destination: "Zurich, Switzerland" },
  { id: "b2", customerName: "Marcus Lee", customerAvatarUrl: null, destination: "Bali, Indonesia" },
];

afterEach(() => {
  vi.clearAllMocks();
});

test("selecting a thread shows its fetched history, and switching threads does not leak the previous thread's messages", async () => {
  getThreadMessagesMock.mockImplementation(async (bookingId: string) => {
    if (bookingId === "b1") {
      return [{ id: "m1", senderId: "cust-1", text: "Hi from Sarah", createdAt: "2026-01-01T00:00:00.000Z" }];
    }
    return [{ id: "m2", senderId: "cust-2", text: "Hi from Marcus", createdAt: "2026-01-02T00:00:00.000Z" }];
  });

  render(<InboxClient bookings={bookings} currentUserId="staff-1" />);

  await userEvent.click(screen.getByText("Sarah Jenkins"));
  expect(await screen.findByText("Hi from Sarah")).toBeInTheDocument();

  await userEvent.click(screen.getByText("Marcus Lee"));
  expect(await screen.findByText("Hi from Marcus")).toBeInTheDocument();
  expect(screen.queryByText("Hi from Sarah")).not.toBeInTheDocument();
});
