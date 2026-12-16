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

const { createUserWithRole } = await import("@/lib/auth/admin");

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
