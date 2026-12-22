import { getSessionRole, getSessionUser, ROLE_HOME_PATH } from "@/lib/auth/roles";

test("getSessionRole reads app_metadata.role, ignoring user_metadata", async () => {
  const fakeClient = {
    auth: {
      getUser: async () => ({
        data: { user: { app_metadata: { role: "staff" }, user_metadata: { role: "admin" } } },
      }),
    },
  } as any;
  expect(await getSessionRole(fakeClient)).toBe("staff");
});

test("getSessionRole returns null when unauthenticated", async () => {
  const fakeClient = { auth: { getUser: async () => ({ data: { user: null } }) } } as any;
  expect(await getSessionRole(fakeClient)).toBeNull();
});

test("getSessionUser resolves the user and their role from a single auth.getUser() call", async () => {
  let callCount = 0;
  const fakeClient = {
    auth: {
      getUser: async () => {
        callCount += 1;
        return {
          data: {
            user: { id: "u1", email: "a@b.com", app_metadata: { role: "admin" } },
          },
        };
      },
    },
  } as any;

  const result = await getSessionUser(fakeClient);

  expect(result).toEqual({
    user: { id: "u1", email: "a@b.com", app_metadata: { role: "admin" } },
    role: "admin",
  });
  expect(callCount).toBe(1);
});

test("getSessionUser returns null when unauthenticated", async () => {
  const fakeClient = { auth: { getUser: async () => ({ data: { user: null } }) } } as any;
  expect(await getSessionUser(fakeClient)).toBeNull();
});

test("getSessionUser resolves role: null for a user whose app_metadata.role is missing or invalid", async () => {
  const fakeClient = {
    auth: { getUser: async () => ({ data: { user: { id: "u1", app_metadata: {} } } }) },
  } as any;
  expect(await getSessionUser(fakeClient)).toEqual({
    user: { id: "u1", app_metadata: {} },
    role: null,
  });
});

test("ROLE_HOME_PATH covers all three roles", () => {
  expect(ROLE_HOME_PATH).toEqual({ admin: "/admin/overview", staff: "/staff/my-trips", customer: "/customer/my-trip" });
});
