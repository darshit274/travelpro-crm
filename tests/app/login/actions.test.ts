import { afterEach, expect, test, vi } from "vitest";

const redirectMock = vi.fn((path: string) => {
  // Mirrors Next's real `redirect()`: it throws a special error that is
  // never meant to be caught by caller code.
  throw new Error(`NEXT_REDIRECT:${path}`);
});
vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

const signInWithPasswordMock = vi.fn();
const createServerSupabaseClientMock = vi.fn(async () => ({
  auth: { signInWithPassword: signInWithPasswordMock },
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

const { signIn } = await import("@/app/login/actions");

function makeFormData(email: string, password: string): FormData {
  const formData = new FormData();
  formData.set("email", email);
  formData.set("password", password);
  return formData;
}

afterEach(() => {
  vi.clearAllMocks();
});

test("signIn redirects to the role's home path on success", async () => {
  signInWithPasswordMock.mockResolvedValue({
    data: { user: { id: "customer-id" } },
    error: null,
  });
  getSessionRoleMock.mockResolvedValue("customer");

  await expect(
    signIn(makeFormData("customer@example.com", "correct-password"))
  ).rejects.toThrow("NEXT_REDIRECT:/customer/my-trip");

  expect(signInWithPasswordMock).toHaveBeenCalledWith({
    email: "customer@example.com",
    password: "correct-password",
  });
  expect(redirectMock).toHaveBeenCalledWith("/customer/my-trip");
});

test("signIn flips accountStatus to active on successful login", async () => {
  signInWithPasswordMock.mockResolvedValue({
    data: { user: { id: "user-123" } },
    error: null,
  });
  getSessionRoleMock.mockResolvedValue("staff");

  await expect(
    signIn(makeFormData("staff@example.com", "correct-password"))
  ).rejects.toThrow("NEXT_REDIRECT:/staff/my-trips");

  expect(markAccountActiveMock).toHaveBeenCalledWith("user-123");
  expect(markAccountActiveMock).toHaveBeenCalledTimes(1);
});

test("signIn returns an error and does not redirect on bad credentials", async () => {
  signInWithPasswordMock.mockResolvedValue({
    data: {},
    error: { message: "Invalid login credentials" },
  });

  const result = await signIn(
    makeFormData("someone@example.com", "wrong-password")
  );

  expect(result).toEqual({ error: "Invalid email or password." });
  expect(redirectMock).not.toHaveBeenCalled();
  expect(getSessionRoleMock).not.toHaveBeenCalled();
});
