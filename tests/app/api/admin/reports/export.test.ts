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

const bookingFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    booking: { findMany: bookingFindManyMock },
  },
}));

const { GET } = await import("@/app/api/admin/reports/export/route");

afterEach(() => {
  vi.clearAllMocks();
});

test("returns 403 for a non-admin session", async () => {
  getSessionRoleMock.mockResolvedValue("staff");

  const res = await GET(new Request("http://localhost/api/admin/reports/export"));

  expect(res.status).toBe(403);
  expect(bookingFindManyMock).not.toHaveBeenCalled();
});

test("streams a CSV with one row per booking", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  bookingFindManyMock.mockResolvedValue([
    {
      bookingCode: "TP-1",
      destination: "Bali",
      totalPrice: "500.00",
      paymentStatus: "Paid in Full",
      createdAt: new Date("2026-01-01"),
    },
  ]);

  const res = await GET(new Request("http://localhost/api/admin/reports/export"));
  const text = await res.text();

  expect(text).toContain("TP-1");
  expect(res.headers.get("Content-Type")).toContain("text/csv");
});

test("comma-escapes a field value that contains a comma", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  bookingFindManyMock.mockResolvedValue([
    {
      bookingCode: "TP-2",
      destination: "Paris, France",
      totalPrice: "900.00",
      paymentStatus: "Pending",
      createdAt: new Date("2026-02-01"),
    },
  ]);

  const res = await GET(new Request("http://localhost/api/admin/reports/export"));
  const text = await res.text();

  expect(text).toContain('"Paris, France"');
});

test("filters by ?from/?to the same way the Reports page does, including the whole `to` day", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  bookingFindManyMock.mockResolvedValue([]);

  await GET(
    new Request("http://localhost/api/admin/reports/export?from=2026-01-01&to=2026-06-30")
  );

  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        createdAt: { gte: new Date("2026-01-01"), lt: new Date("2026-07-01") },
      }),
    })
  );
});

test("does not crash on an invalid ?from/?to — falls back to an unfiltered export", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  bookingFindManyMock.mockResolvedValue([]);

  const res = await GET(
    new Request("http://localhost/api/admin/reports/export?from=not-a-date&to=2026-06-30")
  );

  expect(res.status).toBe(200);
  expect(bookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: {} })
  );
});
