import { afterEach, expect, test, vi } from "vitest";

const redirectMock = vi.fn();
vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

const updateUserMock = vi.fn(async () => ({ data: {}, error: null as { message: string } | null }));
const createServerSupabaseClientMock = vi.fn(async () => ({
  auth: { updateUser: updateUserMock },
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: createServerSupabaseClientMock,
}));

const { submitNewPassword } = await import("@/app/reset-password/actions");

afterEach(() => {
  vi.clearAllMocks();
});

test("submitNewPassword calls auth.updateUser with the new password", async () => {
  await submitNewPassword("newSecret123");

  expect(updateUserMock).toHaveBeenCalledWith({ password: "newSecret123" });
  expect(redirectMock).toHaveBeenCalledWith("/login");
});

test("submitNewPassword returns an error instead of redirecting when updateUser fails", async () => {
  updateUserMock.mockResolvedValueOnce({ data: {}, error: { message: "fail" } });

  const result = await submitNewPassword("newSecret123");

  expect(result).toEqual({ error: "Could not reset password. Try again." });
  expect(redirectMock).not.toHaveBeenCalled();
});
