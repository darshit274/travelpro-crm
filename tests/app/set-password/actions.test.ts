import { afterEach, expect, test, vi } from "vitest";

const redirectMock = vi.fn((path: string) => {
  // Mirrors Next's real `redirect()`: it throws a special error that is
  // never meant to be caught by caller code.
  throw new Error(`NEXT_REDIRECT:${path}`);
});
vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

const updateUserMock = vi.fn();
const getUserMock = vi.fn(async () => ({
  data: { user: { id: "session-user-id" } },
}));
const createServerSupabaseClientMock = vi.fn(async () => ({
  auth: { updateUser: updateUserMock, getUser: getUserMock },
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: createServerSupabaseClientMock,
}));

const getSessionRoleMock = vi.fn();
vi.mock("@/lib/auth/roles", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/auth/roles")>(
      "@/lib/auth/roles"
    );
  return { ...actual, getSessionRole: getSessionRoleMock };
});

const markAccountActiveMock = vi.fn();
vi.mock("@/lib/auth/account-status", () => ({
  markAccountActive: markAccountActiveMock,
}));

const { setPassword } = await import("@/app/set-password/actions");

function makeFormData(password: string): FormData {
  const formData = new FormData();
  formData.set("password", password);
  return formData;
}

afterEach(() => {
  vi.clearAllMocks();
});

test("setPassword updates the password, flips accountStatus, and redirects home", async () => {
  updateUserMock.mockResolvedValue({ error: null });
  getSessionRoleMock.mockResolvedValue("customer");

  await expect(setPassword(makeFormData("new-password-123"))).rejects.toThrow(
    "NEXT_REDIRECT:/customer/my-trip"
  );

  expect(updateUserMock).toHaveBeenCalledWith({ password: "new-password-123" });
  expect(markAccountActiveMock).toHaveBeenCalledWith("session-user-id");
  expect(redirectMock).toHaveBeenCalledWith("/customer/my-trip");
});

test("setPassword returns an error and does not redirect when updateUser fails", async () => {
  updateUserMock.mockResolvedValue({ error: { message: "weak password" } });

  const result = await setPassword(makeFormData("bad"));

  expect(result).toEqual({ error: "Could not set password. Try again." });
  expect(redirectMock).not.toHaveBeenCalled();
  expect(markAccountActiveMock).not.toHaveBeenCalled();
});

test("setPassword succeeds the same way on a second call, after the account is already active", async () => {
  updateUserMock.mockResolvedValue({ error: null });
  getSessionRoleMock.mockResolvedValue("customer");

  await expect(setPassword(makeFormData("first-password"))).rejects.toThrow(
    "NEXT_REDIRECT:/customer/my-trip"
  );
  await expect(setPassword(makeFormData("second-password"))).rejects.toThrow(
    "NEXT_REDIRECT:/customer/my-trip"
  );

  expect(markAccountActiveMock).toHaveBeenCalledTimes(2);
  expect(markAccountActiveMock).toHaveBeenNthCalledWith(1, "session-user-id");
  expect(markAccountActiveMock).toHaveBeenNthCalledWith(2, "session-user-id");
  expect(redirectMock).toHaveBeenCalledTimes(2);
});
