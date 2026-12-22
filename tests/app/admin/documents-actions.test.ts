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

const getSessionUserMock = vi.fn();
vi.mock("@/lib/auth/roles", () => ({
  getSessionUser: getSessionUserMock,
}));

const DEFAULT_CALLER = { id: "admin-1", email: "admin@travelpro.demo" };
function mockCaller(role: "admin" | "staff" | "customer" | null, user = DEFAULT_CALLER) {
  getSessionUserMock.mockResolvedValue(role ? { user, role } : null);
}

const storageUploadMock = vi.fn();
const storageRemoveMock = vi.fn();
vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    storage: { from: () => ({ upload: storageUploadMock, remove: storageRemoveMock }) },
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
  mockCaller("staff");
  const fd = new FormData();
  fd.set("file", new File(["x"], "ticket.pdf", { type: "application/pdf" }));

  expect(await uploadDocument("b1", "flight", "E-Ticket", fd)).toEqual({ error: "Forbidden" });
  expect(storageUploadMock).not.toHaveBeenCalled();
});

test("uploadDocument uploads to Storage and creates a Document row with the storage path", async () => {
  mockCaller("admin");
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
  mockCaller("admin");
  storageUploadMock.mockResolvedValue({ data: null, error: { message: "network error" } });
  const fd = new FormData();
  fd.set("file", new File(["x"], "ticket.pdf", { type: "application/pdf" }));

  const result = await uploadDocument("b1", "flight", "E-Ticket", fd);

  expect(result).toEqual({ error: "Upload failed. Try again." });
  expect(documentCreateMock).not.toHaveBeenCalled();
});

test("uploadDocument rejects a missing/empty file before touching Storage", async () => {
  mockCaller("admin");
  const fd = new FormData();

  const result = await uploadDocument("b1", "flight", "E-Ticket", fd);

  expect(result).toEqual({ error: "Choose a file to upload." });
  expect(storageUploadMock).not.toHaveBeenCalled();
});

test("uploadDocument rejects a file over the size allowlist", async () => {
  mockCaller("admin");
  const big = new File([new Uint8Array(11 * 1024 * 1024)], "huge.pdf", { type: "application/pdf" });
  const fd = new FormData();
  fd.set("file", big);

  const result = await uploadDocument("b1", "flight", "E-Ticket", fd);

  expect(result).toEqual({ error: "File is too large (max 10MB)." });
  expect(storageUploadMock).not.toHaveBeenCalled();
});

test("uploadDocument rejects a file extension outside the allowlist", async () => {
  mockCaller("admin");
  const fd = new FormData();
  fd.set("file", new File(["x"], "script.exe", { type: "application/octet-stream" }));

  const result = await uploadDocument("b1", "flight", "E-Ticket", fd);

  expect(result).toEqual({ error: "Unsupported file type. Allowed: pdf, jpg, jpeg, png, webp." });
  expect(storageUploadMock).not.toHaveBeenCalled();
});

test("uploadDocument sanitizes an unsafe filename before building the storage path", async () => {
  mockCaller("admin");
  storageUploadMock.mockResolvedValue({ data: { path: "bookings/b1/uuid-ticket.pdf" }, error: null });
  const fd = new FormData();
  fd.set("file", new File(["x"], "my ticket (final)!.pdf", { type: "application/pdf" }));

  await uploadDocument("b1", "flight", "E-Ticket", fd);

  const [path] = storageUploadMock.mock.calls[0];
  expect(path).toMatch(/^bookings\/b1\/[a-z0-9-]+\.pdf$/);
});

test("uploadDocument deletes the uploaded storage object when the Document row create fails", async () => {
  mockCaller("admin");
  storageUploadMock.mockResolvedValue({ data: { path: "bookings/b1/uuid-ticket.pdf" }, error: null });
  documentCreateMock.mockRejectedValueOnce(new Error("db down"));
  const fd = new FormData();
  fd.set("file", new File(["x"], "ticket.pdf", { type: "application/pdf" }));

  const result = await uploadDocument("b1", "flight", "E-Ticket", fd);

  expect(result).toEqual({ error: "Upload failed. Try again." });
  expect(storageRemoveMock).toHaveBeenCalledWith(["bookings/b1/uuid-ticket.pdf"]);
});

test("uploadDocument records an audit log entry on success", async () => {
  mockCaller("admin");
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
