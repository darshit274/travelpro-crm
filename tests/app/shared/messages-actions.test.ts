import { afterEach, expect, test, vi } from "vitest";

const getSessionUserIdMock = vi.fn();
vi.mock("@/lib/auth/session", () => ({
  getSessionUserId: getSessionUserIdMock,
}));

const bookingFindUniqueMock = vi.fn();
const messageCreateMock = vi.fn();
const messageUpdateManyMock = vi.fn();
const messageFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    booking: { findUnique: bookingFindUniqueMock },
    message: {
      create: messageCreateMock,
      updateMany: messageUpdateManyMock,
      findMany: messageFindManyMock,
    },
  },
}));

const { sendMessage, markThreadRead, getThreadMessages } = await import(
  "@/app/(portal)/shared/messages-actions"
);

afterEach(() => {
  vi.clearAllMocks();
});

test("sendMessage is Forbidden for a caller who is neither the booking's customer nor its manager", async () => {
  getSessionUserIdMock.mockResolvedValue("outsider-1");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", customerId: "cust-1", managerId: "staff-1" });

  expect(await sendMessage("b1", "hi")).toEqual({ error: "Forbidden" });
  expect(messageCreateMock).not.toHaveBeenCalled();
});

test("sendMessage from the customer sets the manager as receiver", async () => {
  getSessionUserIdMock.mockResolvedValue("cust-1");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", customerId: "cust-1", managerId: "staff-1" });

  await sendMessage("b1", "hi");

  expect(messageCreateMock).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ senderId: "cust-1", receiverId: "staff-1", messageText: "hi" }),
    })
  );
});

test("sendMessage from the manager sets the customer as receiver", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", customerId: "cust-1", managerId: "staff-1" });

  await sendMessage("b1", "hi");

  expect(messageCreateMock).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ senderId: "staff-1", receiverId: "cust-1", messageText: "hi" }),
    })
  );
});

test("markThreadRead marks only this caller's unread received messages as read", async () => {
  getSessionUserIdMock.mockResolvedValue("cust-1");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", customerId: "cust-1", managerId: "staff-1" });

  await markThreadRead("b1");

  expect(messageUpdateManyMock).toHaveBeenCalledWith({
    where: { bookingId: "b1", receiverId: "cust-1", isRead: false },
    data: { isRead: true },
  });
});

test("markThreadRead is Forbidden for a staff caller who doesn't manage this booking", async () => {
  getSessionUserIdMock.mockResolvedValue("other-staff");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", customerId: "cust-1", managerId: "staff-1" });

  expect(await markThreadRead("b1")).toEqual({ error: "Forbidden" });
  expect(messageUpdateManyMock).not.toHaveBeenCalled();
});

test("getThreadMessages is Forbidden for a staff caller who doesn't manage this booking", async () => {
  getSessionUserIdMock.mockResolvedValue("other-staff");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", customerId: "cust-1", managerId: "staff-1" });

  expect(await getThreadMessages("b1")).toEqual({ error: "Forbidden" });
});

test("getThreadMessages returns the thread's messages in plain shape, oldest first", async () => {
  getSessionUserIdMock.mockResolvedValue("cust-1");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", customerId: "cust-1", managerId: "staff-1" });
  messageFindManyMock.mockResolvedValue([
    { id: "m1", senderId: "cust-1", messageText: "hi", createdAt: new Date("2026-01-01") },
  ]);

  const result = await getThreadMessages("b1");

  expect(messageFindManyMock).toHaveBeenCalledWith({
    where: { bookingId: "b1" },
    orderBy: { createdAt: "asc" },
  });
  expect(result).toEqual([
    { id: "m1", senderId: "cust-1", text: "hi", createdAt: new Date("2026-01-01").toISOString() },
  ]);
});
