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

const createUserWithRoleMock = vi.fn();
vi.mock("@/lib/auth/admin", () => ({
  createUserWithRole: createUserWithRoleMock,
}));

const sendEmailMock = vi.fn();
vi.mock("@/lib/email/send", () => ({
  sendEmail: sendEmailMock,
}));

const prismaUserFindUniqueMock = vi.fn();
const prismaBookingCreateMock = vi.fn();
const prismaBookingUpdateMock = vi.fn();
const prismaBookingFindUniqueMock = vi.fn();
const txBookingFindUniqueMock = vi.fn();
const txBookingDeleteMock = vi.fn();
const txBookingUpdateMock = vi.fn();
const transactionMock = vi.fn(async (callback: (tx: unknown) => unknown) =>
  callback({
    booking: {
      findUnique: txBookingFindUniqueMock,
      delete: txBookingDeleteMock,
      update: txBookingUpdateMock,
    },
  })
);
const auditLogCreateMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: prismaUserFindUniqueMock },
    booking: {
      create: prismaBookingCreateMock,
      update: prismaBookingUpdateMock,
      findUnique: prismaBookingFindUniqueMock,
    },
    auditLog: { create: auditLogCreateMock },
    $transaction: transactionMock,
  },
}));

const { createBooking, reassignBookingManager, getBookingDetail, updateBooking, deleteBooking, getBookingEditValues } =
  await import("@/app/(portal)/admin/actions");

const validInput = {
  customerEmail: "sarah@example.com",
  customerName: "Sarah Jenkins",
  destination: "Bali",
  packageName: "Bali Luxury Escape",
  startDate: "2026-01-10",
  endDate: "2026-01-17",
  guests: "2 Adults",
  totalPrice: 7987,
  managerId: "manager-1",
};

const validUpdateInput = {
  destination: "Bali",
  packageName: "Bali Luxury Escape",
  startDate: "2026-01-10",
  endDate: "2026-01-17",
  guests: "2 Adults",
  totalPrice: 7987,
  managerId: "manager-1",
  paymentStatus: "Pending",
  tripStatus: "Upcoming",
};

afterEach(() => {
  vi.clearAllMocks();
});

test("createBooking returns an error and does not touch the database for a staff caller", async () => {
  getSessionRoleMock.mockResolvedValue("staff");

  const result = await createBooking(validInput);

  expect(result).toEqual({ error: "Forbidden" });
  expect(prismaBookingCreateMock).not.toHaveBeenCalled();
});

test("reassignBookingManager returns an error for a customer caller", async () => {
  getSessionRoleMock.mockResolvedValue("customer");

  const result = await reassignBookingManager("booking-1", "manager-1");

  expect(result).toEqual({ error: "Forbidden" });
  expect(prismaBookingUpdateMock).not.toHaveBeenCalled();
});

test("reassignBookingManager succeeds for a senior staff caller", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  getUserMock.mockResolvedValueOnce({ data: { user: { id: "staff-1", email: "staff1@example.com" } } });
  prismaUserFindUniqueMock.mockResolvedValueOnce({ id: "staff-1", role: "staff", staffRank: "senior" });
  prismaUserFindUniqueMock.mockResolvedValueOnce({ id: "manager-2", role: "staff" });

  const result = await reassignBookingManager("b1", "manager-2");

  expect(result).toEqual({ success: true });
});

test("reassignBookingManager is Forbidden for a junior staff caller", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  getUserMock.mockResolvedValueOnce({ data: { user: { id: "staff-1", email: "staff1@example.com" } } });
  prismaUserFindUniqueMock.mockResolvedValueOnce({ id: "staff-1", role: "staff", staffRank: "junior" });

  const result = await reassignBookingManager("b1", "manager-2");

  expect(result).toEqual({ error: "Forbidden" });
});

test("getBookingDetail returns an error for an unauthenticated caller", async () => {
  getSessionRoleMock.mockResolvedValue(null);

  const result = await getBookingDetail("some-id");

  expect(result).toEqual({ error: "Forbidden" });
});

test("createBooking invites a new customer and creates the booking when the email doesn't exist yet", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  // First call is the managerId lookup (a valid staff user); second call is
  // the customerEmail lookup (no existing user with that email).
  prismaUserFindUniqueMock.mockImplementation(async ({ where }) =>
    where.id ? { id: "manager-1", role: "staff" } : null
  );
  createUserWithRoleMock.mockResolvedValue({ id: "new-customer-id" });
  prismaBookingCreateMock.mockResolvedValue({ id: "booking-1" });

  const result = await createBooking(validInput);

  expect(createUserWithRoleMock).toHaveBeenCalledWith({
    email: validInput.customerEmail,
    name: validInput.customerName,
    role: "customer",
  }); // no `password` key — the invite path
  expect(createUserWithRoleMock.mock.calls[0][0]).not.toHaveProperty("password");
  expect(prismaBookingCreateMock).toHaveBeenCalledWith(
    expect.objectContaining({ data: expect.objectContaining({ customerId: "new-customer-id" }) })
  );
  expect(result).toEqual({ bookingId: "booking-1" });
});

test("createBooking records an audit log entry on success", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockImplementation(async ({ where }) =>
    where.id ? { id: "manager-1", role: "staff" } : null
  );
  createUserWithRoleMock.mockResolvedValue({ id: "new-customer-id" });
  prismaBookingCreateMock.mockResolvedValue({ id: "booking-1" });

  await createBooking(validInput);

  expect(auditLogCreateMock).toHaveBeenCalledWith({
    data: expect.objectContaining({
      actorId: "admin-1",
      action: "booking.create",
      entityType: "booking",
      entityId: "booking-1",
    }),
  });
});

test("createBooking emails the customer on success", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockImplementation(async ({ where }) =>
    where.id ? { id: "manager-1", role: "staff" } : null
  );
  createUserWithRoleMock.mockResolvedValue({ id: "new-customer-id" });
  prismaBookingCreateMock.mockResolvedValue({ id: "booking-1" });

  await createBooking(validInput);

  expect(sendEmailMock).toHaveBeenCalledWith(
    expect.objectContaining({
      to: validInput.customerEmail,
      subject: expect.stringContaining(validInput.destination),
    })
  );
});

test("createBooking returns an error instead of throwing when createUserWithRole rejects", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockImplementation(async ({ where }) =>
    where.id ? { id: "manager-1", role: "staff" } : null
  );
  createUserWithRoleMock.mockRejectedValue(new Error("SMTP hourly send limit reached"));

  const result = await createBooking(validInput);

  expect(result).toEqual({
    error: "Something went wrong inviting this customer. Try again.",
  });
  expect(prismaBookingCreateMock).not.toHaveBeenCalled();
});

test("createBooking returns an error instead of throwing when prisma.booking.create rejects", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockImplementation(async ({ where }) =>
    where.id
      ? { id: "manager-1", role: "staff" }
      : { id: "existing-id", role: "customer" }
  );
  prismaBookingCreateMock.mockRejectedValue(new Error("duplicate booking_code"));

  const result = await createBooking(validInput);

  expect(result).toEqual({
    error: "Something went wrong creating the booking. Try again.",
  });
});

test("createBooking reuses an existing customer account without re-inviting", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockImplementation(async ({ where }) =>
    where.id
      ? { id: "manager-1", role: "staff" }
      : { id: "existing-id", role: "customer" }
  );
  prismaBookingCreateMock.mockResolvedValue({ id: "booking-1" });

  await createBooking(validInput);

  expect(createUserWithRoleMock).not.toHaveBeenCalled();
  expect(prismaBookingCreateMock).toHaveBeenCalledWith(
    expect.objectContaining({ data: expect.objectContaining({ customerId: "existing-id" }) })
  );
});

test("createBooking errors when the email belongs to a staff or admin account", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockImplementation(async ({ where }) =>
    where.id
      ? { id: "manager-1", role: "staff" }
      : { id: "staff-id", role: "staff" }
  );

  const result = await createBooking(validInput);

  expect(result).toEqual({
    error: "That email belongs to a staff or admin account, not a customer.",
  });
  expect(prismaBookingCreateMock).not.toHaveBeenCalled();
});

test("createBooking errors when the managerId doesn't exist", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue(null); // manager lookup finds nothing

  const result = await createBooking(validInput);

  expect(result).toEqual({ error: "That manager doesn't exist." });
  expect(prismaBookingCreateMock).not.toHaveBeenCalled();
  expect(createUserWithRoleMock).not.toHaveBeenCalled();
});

test("createBooking errors when the managerId belongs to a non-staff user", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue({ id: "cust-1", role: "customer" });

  const result = await createBooking(validInput);

  expect(result).toEqual({ error: "That manager doesn't exist." });
  expect(prismaBookingCreateMock).not.toHaveBeenCalled();
  expect(createUserWithRoleMock).not.toHaveBeenCalled();
});

test("reassignBookingManager updates managerId when the target is a real staff user", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue({ id: "staff-2", role: "staff" });

  const result = await reassignBookingManager("booking-1", "staff-2");

  expect(prismaBookingUpdateMock).toHaveBeenCalledWith({
    where: { id: "booking-1" },
    data: { managerId: "staff-2" },
  });
  expect(result).toEqual({ success: true });
});

test("reassignBookingManager emails the newly assigned manager", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue({ id: "manager-2", role: "staff", email: "manager2@example.com" });

  await reassignBookingManager("b1", "manager-2");

  expect(sendEmailMock).toHaveBeenCalled();
});

test("reassignBookingManager errors when the target id isn't a staff user", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue(null);

  const result = await reassignBookingManager("booking-1", "not-a-real-id");

  expect(result).toEqual({ error: "That manager doesn't exist." });
  expect(prismaBookingUpdateMock).not.toHaveBeenCalled();
});

test("reassignBookingManager errors when the target id is a customer, not staff", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue({ id: "cust-1", role: "customer" });

  const result = await reassignBookingManager("booking-1", "cust-1");

  expect(result).toEqual({ error: "That manager doesn't exist." });
  expect(prismaBookingUpdateMock).not.toHaveBeenCalled();
});

test("reassignBookingManager records an audit log entry on success", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue({ id: "staff-2", role: "staff" });

  await reassignBookingManager("booking-1", "staff-2");

  expect(auditLogCreateMock).toHaveBeenCalledWith({
    data: expect.objectContaining({
      actorId: "admin-1",
      action: "booking.reassign_manager",
      entityType: "booking",
      entityId: "booking-1",
    }),
  });
});

test("getBookingDetail returns the shaped booking data for an admin caller", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaBookingFindUniqueMock.mockResolvedValue({
    id: "booking-1",
    bookingCode: "TP-12345",
    customer: {
      id: "c1",
      name: "Sarah Jenkins",
      email: "sarah@example.com",
      phone: null,
      accountStatus: "active",
    },
    manager: { id: "m1", name: "Elena Rostova" },
    destination: "Bali",
    packageName: "Bali Luxury Escape",
    startDate: new Date("2026-01-10"),
    endDate: new Date("2026-01-17"),
    guests: "2 Adults",
    totalPrice: "7987.00",
    paymentStatus: "Paid in Full",
    tripStatus: "In Progress",
    itineraryItems: [
      {
        id: "i1",
        dayNumber: 1,
        title: "Arrival",
        location: "Bali",
        dateTime: new Date("2026-01-10T12:00:00Z"),
        state: "active",
      },
    ],
    payments: [],
  });

  const result = await getBookingDetail("booking-1");

  expect(result).toMatchObject({
    id: "booking-1",
    customer: { accountStatus: "active" },
    itinerary: [expect.objectContaining({ title: "Arrival", state: "active" })],
  });
});

test("getBookingDetail includes the booking's payments, formatted", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaBookingFindUniqueMock.mockResolvedValue({
    id: "booking-1",
    bookingCode: "TP-12345",
    customer: { id: "c1", name: "Sarah Jenkins", email: "sarah@example.com", phone: null, accountStatus: "active" },
    manager: null,
    destination: "Bali",
    packageName: "Bali Luxury Escape",
    startDate: new Date("2026-01-10"),
    endDate: new Date("2026-01-17"),
    guests: "2 Adults",
    totalPrice: "7987.00",
    paymentStatus: "Partially Paid",
    tripStatus: "In Progress",
    itineraryItems: [],
    payments: [{ id: "p1", amount: "500.00", paidAt: new Date("2026-12-01") }],
  });

  const result = await getBookingDetail("booking-1");

  expect(result).toMatchObject({
    payments: [{ id: "p1", amount: "$500.00" }],
  });
});

test("getBookingDetail errors when the booking doesn't exist", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaBookingFindUniqueMock.mockResolvedValue(null);

  const result = await getBookingDetail("missing-id");

  expect(result).toEqual({ error: "Booking not found." });
});

test("deleteBooking returns Forbidden for a non-admin caller and never opens a transaction", async () => {
  getSessionRoleMock.mockResolvedValue("staff");
  const result = await deleteBooking("booking-1");
  expect(result).toEqual({ error: "Forbidden" });
  expect(transactionMock).not.toHaveBeenCalled();
});

test("deleteBooking blocks deleting a trip with tripStatus 'In Progress'", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  txBookingFindUniqueMock.mockResolvedValue({ tripStatus: "In Progress" });
  const result = await deleteBooking("booking-1");
  expect(result).toEqual({ error: expect.stringContaining("progress") });
  expect(txBookingDeleteMock).not.toHaveBeenCalled();
});

test("deleteBooking blocks deleting a trip with tripStatus 'Boarding Soon'", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  txBookingFindUniqueMock.mockResolvedValue({ tripStatus: "Boarding Soon" });
  const result = await deleteBooking("booking-1");
  expect(result).toEqual({ error: expect.any(String) });
  expect(txBookingDeleteMock).not.toHaveBeenCalled();
});

test("deleteBooking sets deletedAt instead of hard-deleting a trip with tripStatus 'Upcoming'", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  txBookingFindUniqueMock.mockResolvedValue({ tripStatus: "Upcoming" });
  txBookingUpdateMock.mockResolvedValue({ id: "booking-1" });
  const result = await deleteBooking("booking-1");
  expect(result).toEqual({ success: true });
  expect(txBookingUpdateMock).toHaveBeenCalledWith({
    where: { id: "booking-1" },
    data: { deletedAt: expect.any(Date) },
  });
  expect(txBookingDeleteMock).not.toHaveBeenCalled();
  expect(auditLogCreateMock).toHaveBeenCalledWith({
    data: expect.objectContaining({
      actorId: "admin-1",
      action: "booking.delete",
      entityType: "booking",
      entityId: "booking-1",
    }),
  });
});

test("updateBooking returns Forbidden for a non-admin caller", async () => {
  getSessionRoleMock.mockResolvedValue("customer");
  const result = await updateBooking("booking-1", validUpdateInput);
  expect(result).toEqual({ error: "Forbidden" });
});

test("updateBooking updates the booking's editable fields", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue({ id: "manager-1", role: "staff" });
  prismaBookingUpdateMock.mockResolvedValue({ id: "booking-1" });
  const result = await updateBooking("booking-1", validUpdateInput);
  expect(result).toEqual({ success: true });
  expect(prismaBookingUpdateMock).toHaveBeenCalledWith({
    where: { id: "booking-1" },
    data: expect.objectContaining({ destination: validUpdateInput.destination, tripStatus: validUpdateInput.tripStatus }),
  });
});

test("updateBooking writes only UpdateBookingInput's own fields, ignoring any extra keys sent by the caller", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue({ id: "manager-1", role: "staff" });
  prismaBookingUpdateMock.mockResolvedValue({ id: "booking-1" });
  const inputWithExtraKeys = {
    ...validUpdateInput,
    customerId: "sneaky-customer-id",
    bookingCode: "TP-00000",
    id: "sneaky-id",
  };
  const result = await updateBooking("booking-1", inputWithExtraKeys as typeof validUpdateInput);
  expect(result).toEqual({ success: true });
  expect(prismaBookingUpdateMock).toHaveBeenCalledWith({
    where: { id: "booking-1" },
    data: {
      destination: validUpdateInput.destination,
      packageName: validUpdateInput.packageName,
      startDate: new Date(validUpdateInput.startDate),
      endDate: new Date(validUpdateInput.endDate),
      guests: validUpdateInput.guests,
      totalPrice: validUpdateInput.totalPrice,
      paymentStatus: validUpdateInput.paymentStatus,
      tripStatus: validUpdateInput.tripStatus,
      managerId: validUpdateInput.managerId,
    },
  });
});

test("updateBooking rejects an invalid tripStatus without touching the database", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue({ id: "manager-1", role: "staff" });
  const result = await updateBooking("booking-1", { ...validUpdateInput, tripStatus: "In progress" });
  expect(result).toEqual({ error: "Invalid trip status." });
  expect(prismaBookingUpdateMock).not.toHaveBeenCalled();
});

test("updateBooking emails the new manager only when managerId actually changed", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue({ id: "new-manager", role: "staff", email: "new-manager@example.com" });
  prismaBookingFindUniqueMock.mockResolvedValueOnce({ managerId: "old-manager" });
  prismaBookingUpdateMock.mockResolvedValue({ id: "booking-1" });

  await updateBooking("booking-1", { ...validUpdateInput, managerId: "new-manager" });

  expect(sendEmailMock).toHaveBeenCalled();
});

test("updateBooking does not email when managerId is unchanged", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaUserFindUniqueMock.mockResolvedValue({ id: "same-manager", role: "staff", email: "same-manager@example.com" });
  prismaBookingFindUniqueMock.mockResolvedValueOnce({ managerId: "same-manager" });
  prismaBookingUpdateMock.mockResolvedValue({ id: "booking-1" });

  await updateBooking("booking-1", { ...validUpdateInput, managerId: "same-manager" });

  expect(sendEmailMock).not.toHaveBeenCalled();
});

test("getBookingEditValues returns Forbidden for a non-admin caller", async () => {
  getSessionRoleMock.mockResolvedValue(null);
  const result = await getBookingEditValues("booking-1");
  expect(result).toEqual({ error: "Forbidden" });
});

test("getBookingEditValues returns raw editable values, not the currency-formatted totalPrice getBookingDetail uses", async () => {
  getSessionRoleMock.mockResolvedValue("admin");
  prismaBookingFindUniqueMock.mockResolvedValue({
    destination: "Bali", packageName: "Luxury Escape",
    startDate: new Date("2026-01-10"), endDate: new Date("2026-01-17"),
    guests: "2 Adults", totalPrice: "7987.00", paymentStatus: "Paid in Full",
    tripStatus: "Upcoming", managerId: "manager-1",
  });
  const result = await getBookingEditValues("booking-1");
  expect(result).toEqual({
    destination: "Bali", packageName: "Luxury Escape",
    startDate: "2026-01-10T00:00:00.000Z", endDate: "2026-01-17T00:00:00.000Z",
    guests: "2 Adults", totalPrice: 7987, paymentStatus: "Paid in Full",
    tripStatus: "Upcoming", managerId: "manager-1",
  });
});
