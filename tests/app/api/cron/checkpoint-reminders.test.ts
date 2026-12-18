import { afterEach, beforeEach, expect, test, vi } from "vitest";

const sendEmailMock = vi.fn();
vi.mock("@/lib/email/send", () => ({
  sendEmail: sendEmailMock,
}));

const checkpointFindManyMock = vi.fn();
const checkpointUpdateMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    checkpoint: { findMany: checkpointFindManyMock, update: checkpointUpdateMock },
  },
}));

const { POST } = await import("@/app/api/cron/checkpoint-reminders/route");

beforeEach(() => {
  process.env.CRON_SECRET = "right-secret";
});

afterEach(() => {
  vi.clearAllMocks();
  delete process.env.CRON_SECRET;
});

test("rejects a request without a valid CRON_SECRET", async () => {
  const req = new Request("http://localhost/api/cron/checkpoint-reminders", {
    method: "POST",
    headers: { Authorization: "Bearer wrong" },
  });

  const res = await POST(req);

  expect(res.status).toBe(401);
  expect(checkpointFindManyMock).not.toHaveBeenCalled();
});

test("rejects a request with no Authorization header at all", async () => {
  const req = new Request("http://localhost/api/cron/checkpoint-reminders", {
    method: "POST",
  });

  const res = await POST(req);

  expect(res.status).toBe(401);
  expect(checkpointFindManyMock).not.toHaveBeenCalled();
});

test("emails each due checkpoint's customer and sets reminderSentAt", async () => {
  checkpointFindManyMock.mockResolvedValue([
    {
      id: "cp1",
      taskDescription: "Airport pickup",
      booking: { customer: { email: "a@example.com" } },
    },
  ]);
  const req = new Request("http://localhost/api/cron/checkpoint-reminders", {
    method: "POST",
    headers: { Authorization: "Bearer right-secret" },
  });

  await POST(req);

  expect(sendEmailMock).toHaveBeenCalledWith(expect.objectContaining({ to: "a@example.com" }));
  expect(checkpointUpdateMock).toHaveBeenCalledWith({
    where: { id: "cp1" },
    data: { reminderSentAt: expect.any(Date) },
  });
});

test("only queries checkpoints due in the next 24h, not completed, not already reminded", async () => {
  checkpointFindManyMock.mockResolvedValue([]);
  const req = new Request("http://localhost/api/cron/checkpoint-reminders", {
    method: "POST",
    headers: { Authorization: "Bearer right-secret" },
  });

  await POST(req);

  expect(checkpointFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        isCompleted: false,
        reminderSentAt: null,
        scheduledTime: expect.objectContaining({ gte: expect.any(Date), lte: expect.any(Date) }),
      }),
    })
  );
});
