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

const bookingFindUniqueMock = vi.fn();
const bookingUpdateMock = vi.fn();
const paymentCreateMock = vi.fn();
const paymentAggregateMock = vi.fn();
const auditLogCreateMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    booking: { findUnique: bookingFindUniqueMock, update: bookingUpdateMock },
    payment: { create: paymentCreateMock, aggregate: paymentAggregateMock },
    auditLog: { create: auditLogCreateMock },
  },
}));

const { recordPayment } = await import("@/app/(portal)/admin/payments-actions");

afterEach(() => {
  vi.clearAllMocks();
});

test("recordPayment is Forbidden for a non-admin caller", async () => {
  mockCaller("customer");

  expect(await recordPayment("b1", 500)).toEqual({ error: "Forbidden" });
  expect(paymentCreateMock).not.toHaveBeenCalled();
});

test("recordPayment creates a succeeded Payment and recomputes paymentStatus to Paid in Full", async () => {
  mockCaller("admin");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", totalPrice: "500.00" });
  paymentAggregateMock.mockResolvedValue({ _sum: { amount: "500.00" } });

  await recordPayment("b1", 500);

  expect(paymentCreateMock).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ bookingId: "b1", amount: 500, status: "succeeded" }),
    })
  );
  expect(bookingUpdateMock).toHaveBeenCalledWith({
    where: { id: "b1" },
    data: { paymentStatus: "Paid in Full" },
  });
});

test("recordPayment recomputes paymentStatus to Partially Paid when the running total is under totalPrice", async () => {
  mockCaller("admin");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", totalPrice: "500.00" });
  paymentAggregateMock.mockResolvedValue({ _sum: { amount: "200.00" } });

  await recordPayment("b1", 200);

  expect(bookingUpdateMock).toHaveBeenCalledWith({
    where: { id: "b1" },
    data: { paymentStatus: "Partially Paid" },
  });
});

test("recordPayment rejects a zero or negative amount before touching the booking", async () => {
  mockCaller("admin");

  expect(await recordPayment("b1", 0)).toEqual({ error: "Enter a payment amount greater than $0." });
  expect(await recordPayment("b1", -50)).toEqual({ error: "Enter a payment amount greater than $0." });
  expect(bookingFindUniqueMock).not.toHaveBeenCalled();
  expect(paymentCreateMock).not.toHaveBeenCalled();
});

test("recordPayment rejects a non-finite amount", async () => {
  mockCaller("admin");

  expect(await recordPayment("b1", NaN)).toEqual({ error: "Enter a payment amount greater than $0." });
  expect(paymentCreateMock).not.toHaveBeenCalled();
});

test("recordPayment errors when the booking doesn't exist", async () => {
  mockCaller("admin");
  bookingFindUniqueMock.mockResolvedValue(null);

  const result = await recordPayment("missing", 500);

  expect(result).toEqual({ error: "Booking not found." });
  expect(paymentCreateMock).not.toHaveBeenCalled();
});

test("recordPayment records an audit log entry on success", async () => {
  mockCaller("admin");
  bookingFindUniqueMock.mockResolvedValue({ id: "b1", totalPrice: "500.00" });
  paymentAggregateMock.mockResolvedValue({ _sum: { amount: "500.00" } });

  await recordPayment("b1", 500);

  expect(auditLogCreateMock).toHaveBeenCalledWith({
    data: expect.objectContaining({
      actorId: "admin-1",
      action: "payment.record",
      entityType: "booking",
      entityId: "b1",
    }),
  });
});
