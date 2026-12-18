import { afterEach, expect, test, vi } from "vitest";

const getUserMock = vi.fn(async () => ({
  data: { user: { id: "admin-1", email: "admin@travelpro.demo" } },
}));
const createServerSupabaseClientMock = vi.fn(async () => ({
  auth: { getUser: getUserMock },
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: createServerSupabaseClientMock,
}));

const getSessionRoleMock = vi.fn();
vi.mock("@/lib/auth/roles", () => ({
  getSessionRole: getSessionRoleMock,
}));

const storageUploadMock = vi.fn();
vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    storage: { from: () => ({ upload: storageUploadMock }) },
  })),
}));

const documentCreateMock = vi.fn();
const auditLogCreateMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    document: { create: documentCreateMock },
    auditLog: { create: auditLogCreateMock },
  },
}));

const { uploadDocument } = await import("@/app/(portal)/admin/documents-actions");

afterEach(() => {
  vi.clearAllMocks();
});

test("uploadDocument is Forbidden for a non-admin caller", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  const fd = new FormData();
  fd.set("file", new File(["x"], "ticket.pdf", { type: "application/pdf" }));

  expect(await uploadDocument("b1", "flight", "E-Ticket", fd)).toEqual({ error: "Forbidden" });
  expect(storageUploadMock).not.toHaveBeenCalled();
});

test("uploadDocument uploads to Storage and creates a Document row with the storage path", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  storageUploadMock.mockResolvedValue({ data: { path: "bookings/b1/uuid-ticket.pdf" }, error: null });
  const fd = new FormData();
  fd.set("file", new File(["x"], "ticket.pdf", { type: "application/pdf" }));

  await uploadDocument("b1", "flight", "E-Ticket", fd);

  expect(documentCreateMock).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        bookingId: "b1",
        type: "flight",
        title: "E-Ticket",
        fileUrl: "bookings/b1/uuid-ticket.pdf",
      }),
    })
  );
});

test("uploadDocument returns an error when the Storage upload fails", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  storageUploadMock.mockResolvedValue({ data: null, error: { message: "network error" } });
  const fd = new FormData();
  fd.set("file", new File(["x"], "ticket.pdf", { type: "application/pdf" }));

  const result = await uploadDocument("b1", "flight", "E-Ticket", fd);

  expect(result).toEqual({ error: "Upload failed. Try again." });
  expect(documentCreateMock).not.toHaveBeenCalled();
});

test("uploadDocument records an audit log entry on success", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  storageUploadMock.mockResolvedValue({ data: { path: "bookings/b1/uuid-ticket.pdf" }, error: null });
  const fd = new FormData();
  fd.set("file", new File(["x"], "ticket.pdf", { type: "application/pdf" }));

  await uploadDocument("b1", "flight", "E-Ticket", fd);

  expect(auditLogCreateMock).toHaveBeenCalledWith({
    data: expect.objectContaining({
      actorId: "admin-1",
      action: "document.upload",
      entityType: "booking",
      entityId: "b1",
    }),
  });
});
