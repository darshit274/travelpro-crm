import { afterEach, expect, test, vi } from "vitest";

const getUserMock = vi.fn(async () => ({
  data: { user: { id: "admin-1", email: "admin@travelpro.demo" } },
}));
const createServerSupabaseClientMock = vi.fn(async () => ({
  auth: { getUser: getUserMock },
}));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: createServerSupabaseClientMock }));

const getSessionRoleMock = vi.fn();
vi.mock("@/lib/auth/roles", () => ({ getSessionRole: getSessionRoleMock }));

const deleteUserAccountMock = vi.fn();
const updateUserEmailMock = vi.fn();
vi.mock("@/lib/auth/admin", () => ({
  deleteUserAccount: (...args: unknown[]) => deleteUserAccountMock(...args),
  updateUserEmail: (...args: unknown[]) => updateUserEmailMock(...args),
}));

const userFindUniqueMock = vi.fn();
const userUpdateMock = vi.fn();
const userDeleteMock = vi.fn();
const txBookingFindFirstMock = vi.fn();
const txBookingUpdateManyMock = vi.fn();
const transactionMock = vi.fn(async (callback: (tx: unknown) => unknown) =>
  callback({ booking: { findFirst: txBookingFindFirstMock, updateMany: txBookingUpdateManyMock } })
);
const auditLogCreateMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: userFindUniqueMock, update: userUpdateMock, delete: userDeleteMock },
    auditLog: { create: auditLogCreateMock },
    $transaction: transactionMock,
  },
}));

const { getUserEditValues, updateUser, deleteUser, getCustomerProfile } =
  await import("@/app/(portal)/admin/user-actions");

const staffRecord = { id: "s1", role: "staff", name: "Elena", email: "elena@example.com", phone: null, region: "Europe", status: "Online", capacity: 5 };
const customerRecord = { id: "c1", role: "customer", name: "Sarah", email: "sarah@example.com", phone: null };

afterEach(() => vi.clearAllMocks());

test("getUserEditValues returns Forbidden for a non-admin caller", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  expect(await getUserEditValues("s1")).toEqual({ error: "Forbidden" });
});

test("getUserEditValues returns a staff member's full editable field set", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(staffRecord);
  expect(await getUserEditValues("s1")).toEqual(staffRecord);
});

test("getUserEditValues returns an error for an id that isn't a staff or customer account", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue({ id: "a1", role: "admin", name: "Admin User", email: "admin@example.com", phone: null, region: null, status: null, capacity: null });
  expect(await getUserEditValues("a1")).toEqual({ error: expect.any(String) });
});

test("updateUser updates name/email/phone plus staff-only fields when role is staff", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(staffRecord);
  userUpdateMock.mockResolvedValue({});
  const result = await updateUser("s1", { name: "Elena R", email: "elena@example.com", phone: "555", region: "Americas", status: "Online", capacity: 6 });
  expect(result).toEqual({ success: true });
  expect(userUpdateMock).toHaveBeenCalledWith({
    where: { id: "s1" },
    data: expect.objectContaining({ name: "Elena R", region: "Americas", capacity: 6 }),
  });
  expect(updateUserEmailMock).not.toHaveBeenCalled(); // email unchanged
  expect(auditLogCreateMock).toHaveBeenCalledWith({
    data: expect.objectContaining({
      actorId: "admin-1",
      action: "user.update",
      entityType: "user",
      entityId: "s1",
    }),
  });
});

test("updateUser updates the Supabase Auth email when the email changes, Prisma first", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(customerRecord);
  userUpdateMock.mockResolvedValue({});
  updateUserEmailMock.mockResolvedValue(undefined);
  const result = await updateUser("c1", { name: "Sarah", email: "new@example.com", phone: null });
  expect(result).toEqual({ success: true });
  expect(userUpdateMock).toHaveBeenCalledWith({ where: { id: "c1" }, data: expect.objectContaining({ email: "new@example.com" }) });
  expect(updateUserEmailMock).toHaveBeenCalledWith("c1", "new@example.com");
});

test("updateUser reverts the Prisma email change when updateUserEmail fails", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(customerRecord);
  userUpdateMock.mockResolvedValue({});
  updateUserEmailMock.mockRejectedValue(new Error("boom"));
  const result = await updateUser("c1", { name: "Sarah", email: "new@example.com", phone: null });
  expect(result).toEqual({ error: expect.any(String) });
  expect(userUpdateMock).toHaveBeenNthCalledWith(2, { where: { id: "c1" }, data: { email: customerRecord.email } });
});

test("deleteUser blocks deleting a customer who has a live-status booking", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(customerRecord);
  txBookingFindFirstMock.mockResolvedValue({ id: "b1" });
  const result = await deleteUser("c1");
  expect(result).toEqual({ error: expect.any(String) });
  expect(deleteUserAccountMock).not.toHaveBeenCalled();
  expect(userDeleteMock).not.toHaveBeenCalled();
});

test("deleteUser blocks deleting a staff member who manages a live-status booking", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(staffRecord);
  txBookingFindFirstMock.mockResolvedValue({ id: "b1" });
  const result = await deleteUser("s1");
  expect(result).toEqual({ error: expect.any(String) });
  expect(txBookingUpdateManyMock).not.toHaveBeenCalled();
});

test("deleteUser blocks deleting a staff member who has a checkpoint on a live-status booking they don't manage", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(staffRecord);
  // Simulates a booking managed by someone else ("m2") where this staff
  // member ("s1") still has a checkpoint on a live ("In Progress") trip.
  txBookingFindFirstMock.mockImplementation(async ({ where }: { where: { OR: Array<Record<string, unknown>> } }) => {
    const matchesCheckpoint = where.OR.some(
      (clause) =>
        "checkpoints" in clause &&
        (clause as { checkpoints: { some: { staffId: string } } }).checkpoints
          .some.staffId === "s1"
    );
    return matchesCheckpoint ? { id: "b1", managerId: "m2" } : null;
  });
  const result = await deleteUser("s1");
  expect(result).toEqual({ error: expect.any(String) });
  expect(txBookingFindFirstMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        tripStatus: { in: ["Boarding Soon", "In Progress"] },
        OR: expect.arrayContaining([
          { managerId: "s1" },
          { checkpoints: { some: { staffId: "s1" } } },
          { documents: { some: { uploadedBy: "s1" } } },
          {
            messages: {
              some: { OR: [{ senderId: "s1" }, { receiverId: "s1" }] },
            },
          },
        ]),
      }),
    })
  );
  expect(txBookingUpdateManyMock).not.toHaveBeenCalled();
  expect(deleteUserAccountMock).not.toHaveBeenCalled();
  expect(userDeleteMock).not.toHaveBeenCalled();
});

test("deleteUser unassigns a staff member's other bookings, then deletes the Auth user, then the Prisma row", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(staffRecord);
  txBookingFindFirstMock.mockResolvedValue(null);
  txBookingUpdateManyMock.mockResolvedValue({ count: 2 });
  deleteUserAccountMock.mockResolvedValue(undefined);
  userDeleteMock.mockResolvedValue({});
  const result = await deleteUser("s1");
  expect(result).toEqual({ success: true });
  expect(txBookingUpdateManyMock).toHaveBeenCalledWith({ where: { managerId: "s1" }, data: { managerId: null } });
  expect(deleteUserAccountMock).toHaveBeenCalledWith("s1");
  expect(userDeleteMock).toHaveBeenCalledWith({ where: { id: "s1" } });
  expect(auditLogCreateMock).toHaveBeenCalledWith({
    data: expect.objectContaining({
      actorId: "admin-1",
      action: "user.delete",
      entityType: "user",
      entityId: "s1",
    }),
  });
});

test("deleteUser deletes a customer with no live booking: Auth user before the Prisma row", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(customerRecord);
  txBookingFindFirstMock.mockResolvedValue(null);
  deleteUserAccountMock.mockResolvedValue(undefined);
  userDeleteMock.mockResolvedValue({});
  const result = await deleteUser("c1");
  expect(result).toEqual({ success: true });
  expect(deleteUserAccountMock).toHaveBeenCalledWith("c1");
  expect(userDeleteMock).toHaveBeenCalledWith({ where: { id: "c1" } });
});

test("deleteUser reports an error without deleting the Prisma row when deleteUserAccount fails", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue(customerRecord);
  txBookingFindFirstMock.mockResolvedValue(null);
  deleteUserAccountMock.mockRejectedValue(new Error("boom"));
  const result = await deleteUser("c1");
  expect(result).toEqual({ error: expect.any(String) });
  expect(userDeleteMock).not.toHaveBeenCalled();
});

test("getCustomerProfile returns Forbidden for a non-admin caller", async () => {
  getSessionRoleMock.mockResolvedValue("customer");
  expect(await getCustomerProfile("c1")).toEqual({ error: "Forbidden" });
});

test("getCustomerProfile returns the customer's account fields and mapped bookings", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  userFindUniqueMock.mockResolvedValue({
    id: "c1", name: "Sarah", email: "sarah@example.com", phone: null,
    avatarUrl: null, accountStatus: "active",
    bookingsAsCustomer: [{
      id: "b1", bookingCode: "TP-1", destination: "Bali", tripStatus: "Upcoming",
      startDate: new Date("2026-01-10"), endDate: new Date("2026-01-17"),
    }],
  });
  const result = await getCustomerProfile("c1");
  expect(result).toEqual({
    id: "c1", name: "Sarah", email: "sarah@example.com", phone: null,
    avatarUrl: null, accountStatus: "active",
    bookings: [{ id: "b1", bookingCode: "TP-1", destination: "Bali", dates: "Jan 10 - Jan 17", tripStatus: "Upcoming" }],
  });
});
