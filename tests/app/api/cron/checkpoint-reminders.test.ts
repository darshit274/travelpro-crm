import { afterEach, beforeEach, expect, test, vi } from "vitest";

const sendEmailMock = vi.fn();
vi.mock("@/lib/email/send", () => ({
  sendEmail: sendEmailMock,
}));

const checkpointFindManyMock = vi.fn();
const checkpointUpdateManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    checkpoint: { findMany: checkpointFindManyMock, updateMany: checkpointUpdateManyMock },
  },
}));

const { GET, POST } = await import("@/app/api/cron/checkpoint-reminders/route");

beforeEach(() => {
  process.env.CRON_SECRET = "right-secret";
  checkpointUpdateManyMock.mockResolvedValue({ count: 1 });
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

test("emails each due checkpoint's customer after atomically claiming it", async () => {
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

  expect(checkpointUpdateManyMock).toHaveBeenCalledWith({
    where: { id: "cp1", reminderSentAt: null },
    data: { reminderSentAt: expect.any(Date) },
  });
  expect(sendEmailMock).toHaveBeenCalledWith(expect.objectContaining({ to: "a@example.com" }));
});

test("skips sending when a concurrent run already claimed the checkpoint (updateMany count 0)", async () => {
  checkpointFindManyMock.mockResolvedValue([
    {
      id: "cp1",
      taskDescription: "Airport pickup",
      booking: { customer: { email: "a@example.com" } },
    },
  ]);
  checkpointUpdateManyMock.mockResolvedValue({ count: 0 });
  const req = new Request("http://localhost/api/cron/checkpoint-reminders", {
    method: "POST",
    headers: { Authorization: "Bearer right-secret" },
  });

  await POST(req);

  expect(sendEmailMock).not.toHaveBeenCalled();
});

test("releases the claim when the email send fails, so a later run retries", async () => {
  checkpointFindManyMock.mockResolvedValue([
    {
      id: "cp1",
      taskDescription: "Airport pickup",
      booking: { customer: { email: "a@example.com" } },
    },
  ]);
  sendEmailMock.mockRejectedValueOnce(new Error("smtp down"));
  const req = new Request("http://localhost/api/cron/checkpoint-reminders", {
    method: "POST",
    headers: { Authorization: "Bearer right-secret" },
  });

  await POST(req);

  expect(checkpointUpdateManyMock).toHaveBeenCalledWith({
    where: { id: "cp1" },
    data: { reminderSentAt: null },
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

test("never reminds about a checkpoint on a soft-deleted booking", async () => {
  checkpointFindManyMock.mockResolvedValue([]);
  const req = new Request("http://localhost/api/cron/checkpoint-reminders", {
    method: "POST",
    headers: { Authorization: "Bearer right-secret" },
  });

  await POST(req);

  expect(checkpointFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        booking: { deletedAt: null },
      }),
    })
  );
});

test("also responds to GET — the method Vercel Cron actually sends", async () => {
  checkpointFindManyMock.mockResolvedValue([]);
  const req = new Request("http://localhost/api/cron/checkpoint-reminders", {
    method: "GET",
    headers: { Authorization: "Bearer right-secret" },
  });

  const res = await GET(req);

  expect(res.status).toBe(200);
});
