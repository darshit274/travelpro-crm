// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const sendMessageMock = vi.fn();
const markThreadReadMock = vi.fn();
vi.mock("@/app/(portal)/shared/messages-actions", () => ({
  sendMessage: (...args: unknown[]) => sendMessageMock(...args),
  markThreadRead: (...args: unknown[]) => markThreadReadMock(...args),
}));

const onMock = vi.fn(() => ({ subscribe: subscribeMock }));
const subscribeMock = vi.fn();
const removeChannelMock = vi.fn();
const channelMock = vi.fn(() => ({ on: onMock }));
vi.mock("@/lib/supabase/client", () => ({
  createBrowserClient: () => ({
    channel: channelMock,
    removeChannel: removeChannelMock,
  }),
}));

const { MessageThread } = await import("@/components/chat/message-thread");

afterEach(() => {
  vi.clearAllMocks();
});

test("renders initial messages and calls markThreadRead on mount", () => {
  render(
    <MessageThread
      bookingId="b1"
      currentUserId="cust-1"
      initialMessages={[
        { id: "m1", senderId: "staff-1", text: "Hi there", createdAt: "2026-12-18T00:00:00.000Z" },
      ]}
    />
  );

  expect(screen.getByText("Hi there")).toBeInTheDocument();
  expect(markThreadReadMock).toHaveBeenCalledWith("b1");
});

test("submitting the send box calls sendMessage and clears the input", async () => {
  sendMessageMock.mockResolvedValue({ success: true });
  render(<MessageThread bookingId="b1" currentUserId="cust-1" initialMessages={[]} />);

  await userEvent.type(screen.getByRole("textbox"), "hello");
  await userEvent.click(screen.getByRole("button", { name: /send/i }));

  expect(sendMessageMock).toHaveBeenCalledWith("b1", "hello");
  expect(screen.getByRole("textbox")).toHaveValue("");
});

test("subscribes to a Supabase Realtime channel scoped to this booking's messages", () => {
  render(<MessageThread bookingId="b1" currentUserId="cust-1" initialMessages={[]} />);

  expect(channelMock).toHaveBeenCalledWith(expect.stringContaining("b1"));
  expect(onMock).toHaveBeenCalledWith(
    "postgres_changes",
    expect.objectContaining({ event: "INSERT", table: "messages", filter: expect.stringContaining("bookingId=eq.b1") }),
    expect.any(Function)
  );
});
