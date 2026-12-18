import { afterEach, expect, test, vi } from "vitest";

// Fake Supabase admin client: inviteUserByEmail/updateUserById/createUser/
// deleteUser are all vi.fn()s so no real network call or email is ever
// made. This covers createUserWithRole's own logic (including which
// accountStatus it writes) without touching the live Supabase project.
const inviteUserByEmailMock = vi.fn();
const updateUserByIdMock = vi.fn();
const createUserMock = vi.fn();
const deleteUserMock = vi.fn();
const createClientMock = vi.fn(() => ({
  auth: {
    admin: {
      inviteUserByEmail: inviteUserByEmailMock,
      updateUserById: updateUserByIdMock,
      createUser: createUserMock,
      deleteUser: deleteUserMock,
    },
  },
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: createClientMock,
}));

const userCreateMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { create: userCreateMock } },
}));

const { createUserWithRole, deleteUserAccount, updateUserEmail, setUserRole, banUserAccount, unbanUserAccount } =
  await import("@/lib/auth/admin");

afterEach(() => {
  vi.clearAllMocks();
});

test("createUserWithRole sets accountStatus to invited on the email-invite path (no password)", async () => {
  inviteUserByEmailMock.mockResolvedValue({
    data: { user: { id: "invited-id" } },
    error: null,
  });
  updateUserByIdMock.mockResolvedValue({ error: null });
  userCreateMock.mockResolvedValue({ id: "invited-id" });

  const result = await createUserWithRole({
    email: "invitee@example.com",
    name: "Invitee",
    role: "staff",
  });

  expect(result).toEqual({ id: "invited-id" });
  expect(inviteUserByEmailMock).toHaveBeenCalledWith("invitee@example.com", {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`,
  });
  expect(userCreateMock).toHaveBeenCalledWith({
    data: {
      id: "invited-id",
      name: "Invitee",
      email: "invitee@example.com",
      role: "staff",
      accountStatus: "invited",
      capacity: 5,
      status: "Online",
    },
  });
});

test("createUserWithRole sets capacity/status defaults for a staff invite", async () => {
  inviteUserByEmailMock.mockResolvedValue({
    data: { user: { id: "staff-id" } },
    error: null,
  });
  updateUserByIdMock.mockResolvedValue({ error: null });
  userCreateMock.mockResolvedValue({ id: "staff-id" });

  await createUserWithRole({
    email: "newstaff@example.com",
    name: "New Staff",
    role: "staff",
  });

  expect(userCreateMock).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ capacity: 5, status: "Online" }),
    })
  );
});

test("createUserWithRole does not set capacity/status for a non-staff invite", async () => {
  inviteUserByEmailMock.mockResolvedValue({
    data: { user: { id: "customer-id" } },
    error: null,
  });
  updateUserByIdMock.mockResolvedValue({ error: null });
  userCreateMock.mockResolvedValue({ id: "customer-id" });

  await createUserWithRole({
    email: "newcustomer@example.com",
    name: "New Customer",
    role: "customer",
  });

  expect(userCreateMock).toHaveBeenCalledWith({
    data: {
      id: "customer-id",
      name: "New Customer",
      email: "newcustomer@example.com",
      role: "customer",
      accountStatus: "invited",
    },
  });
});

test("createUserWithRole sets accountStatus to active on the password path", async () => {
  createUserMock.mockResolvedValue({
    data: { user: { id: "active-id" } },
    error: null,
  });
  userCreateMock.mockResolvedValue({ id: "active-id" });

  const result = await createUserWithRole({
    email: "active@example.com",
    name: "Active Person",
    role: "customer",
    password: "SomePassword!23",
  });

  expect(result).toEqual({ id: "active-id" });
  expect(createUserMock).toHaveBeenCalledWith(
    expect.objectContaining({
      email: "active@example.com",
      password: "SomePassword!23",
    })
  );
  expect(userCreateMock).toHaveBeenCalledWith({
    data: {
      id: "active-id",
      name: "Active Person",
      email: "active@example.com",
      role: "customer",
      accountStatus: "active",
    },
  });
});

test("deleteUserAccount calls supabase auth.admin.deleteUser with the given id", async () => {
  deleteUserMock.mockResolvedValue({ error: null });
  await deleteUserAccount("user-1");
  expect(deleteUserMock).toHaveBeenCalledWith("user-1");
});

test("deleteUserAccount throws when supabase returns an error", async () => {
  deleteUserMock.mockResolvedValue({ error: { message: "boom" } });
  await expect(deleteUserAccount("user-1")).rejects.toThrow("boom");
});

test("deleteUserAccount resolves without throwing when the auth user is already deleted (status 404)", async () => {
  deleteUserMock.mockResolvedValue({
    error: { message: "User not found", status: 404 },
  });
  await expect(deleteUserAccount("user-1")).resolves.toBeUndefined();
});

test("deleteUserAccount resolves without throwing when the auth user is already deleted (code user_not_found)", async () => {
  deleteUserMock.mockResolvedValue({
    error: { message: "User not found", code: "user_not_found" },
  });
  await expect(deleteUserAccount("user-1")).resolves.toBeUndefined();
});

test("updateUserEmail calls supabase auth.admin.updateUserById with the new email", async () => {
  updateUserByIdMock.mockResolvedValue({ error: null });
  await updateUserEmail("user-1", "new@example.com");
  expect(updateUserByIdMock).toHaveBeenCalledWith("user-1", { email: "new@example.com" });
});

test("updateUserEmail throws when supabase returns an error", async () => {
  updateUserByIdMock.mockResolvedValue({ error: { message: "boom" } });
  await expect(updateUserEmail("user-1", "new@example.com")).rejects.toThrow("boom");
});

test("setUserRole calls supabase auth.admin.updateUserById with app_metadata.role", async () => {
  updateUserByIdMock.mockResolvedValue({ error: null });
  await setUserRole("user-1", "customer");
  expect(updateUserByIdMock).toHaveBeenCalledWith("user-1", {
    app_metadata: { role: "customer" },
  });
});

test("setUserRole throws when supabase returns an error", async () => {
  updateUserByIdMock.mockResolvedValue({ error: { message: "boom" } });
  await expect(setUserRole("user-1", "customer")).rejects.toThrow("boom");
});

test("banUserAccount calls supabase auth.admin.updateUserById with a ~10-year ban_duration", async () => {
  updateUserByIdMock.mockResolvedValue({ error: null });
  await banUserAccount("user-1");
  expect(updateUserByIdMock).toHaveBeenCalledWith("user-1", { ban_duration: "87600h" });
});

test("banUserAccount throws when supabase returns an error", async () => {
  updateUserByIdMock.mockResolvedValue({ error: { message: "boom" } });
  await expect(banUserAccount("user-1")).rejects.toThrow("boom");
});

test("unbanUserAccount calls supabase auth.admin.updateUserById with ban_duration 'none'", async () => {
  updateUserByIdMock.mockResolvedValue({ error: null });
  await unbanUserAccount("user-1");
  expect(updateUserByIdMock).toHaveBeenCalledWith("user-1", { ban_duration: "none" });
});

test("unbanUserAccount throws when supabase returns an error", async () => {
  updateUserByIdMock.mockResolvedValue({ error: { message: "boom" } });
  await expect(unbanUserAccount("user-1")).rejects.toThrow("boom");
});
