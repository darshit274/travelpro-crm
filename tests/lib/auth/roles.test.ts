import { getSessionRole, ROLE_HOME_PATH } from "@/lib/auth/roles";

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

test("ROLE_HOME_PATH covers all three roles", () => {
  expect(ROLE_HOME_PATH).toEqual({ admin: "/admin/overview", staff: "/staff/my-trips", customer: "/customer/my-trip" });
});
