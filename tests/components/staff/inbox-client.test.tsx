// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const getThreadMessagesMock = vi.fn();
vi.mock("@/app/(portal)/shared/messages-actions", () => ({
  getThreadMessages: (...args: unknown[]) => getThreadMessagesMock(...args),
}));

const messageThreadMock = vi.fn((_props: unknown) => <div data-testid="message-thread" />);
vi.mock("@/components/chat/message-thread", () => ({
  MessageThread: (props: unknown) => messageThreadMock(props),
}));

const { InboxClient } = await import("@/components/staff/inbox-client");

const bookings = [
  { id: "b1", customerName: "Sarah Jenkins", customerAvatarUrl: null, destination: "Zurich, Switzerland" },
  { id: "b2", customerName: "Marcus Lee", customerAvatarUrl: null, destination: "Bali, Indonesia" },
];

afterEach(() => {
  vi.clearAllMocks();
});

test("lists one entry per booking and shows no thread selected initially", () => {
  render(<InboxClient bookings={bookings} currentUserId="staff-1" />);

  expect(screen.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(screen.getByText("Marcus Lee")).toBeInTheDocument();
  expect(screen.queryByTestId("message-thread")).not.toBeInTheDocument();
});

test("selecting a thread fetches its messages and renders MessageThread for it", async () => {
  getThreadMessagesMock.mockResolvedValue([
    { id: "m1", senderId: "cust-1", text: "hi", createdAt: "2026-01-01T00:00:00.000Z" },
  ]);

  render(<InboxClient bookings={bookings} currentUserId="staff-1" />);
  await userEvent.click(screen.getByText("Sarah Jenkins"));

  expect(getThreadMessagesMock).toHaveBeenCalledWith("b1");
  expect(await screen.findByTestId("message-thread")).toBeInTheDocument();
  expect(messageThreadMock).toHaveBeenCalledWith(
    expect.objectContaining({
      bookingId: "b1",
      currentUserId: "staff-1",
      initialMessages: [
        { id: "m1", senderId: "cust-1", text: "hi", createdAt: "2026-01-01T00:00:00.000Z" },
      ],
    })
  );
});
