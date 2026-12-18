import { afterEach, expect, test, vi } from "vitest";

const redirectMock = vi.fn((path: string) => {
  // Mirrors Next's real `redirect()`: it throws a special error that is
  // never meant to be caught by caller code.
  throw new Error(`NEXT_REDIRECT:${path}`);
});
vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

const signUpMock = vi.fn();
const verifyOtpMock = vi.fn();
const resendMock = vi.fn();
const signOutMock = vi.fn();
const createServerSupabaseClientMock = vi.fn(async () => ({
  auth: {
    signUp: signUpMock,
    verifyOtp: verifyOtpMock,
    resend: resendMock,
    signOut: signOutMock,
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: createServerSupabaseClientMock,
}));

const setUserRoleMock = vi.fn();
const deleteUserAccountMock = vi.fn();
vi.mock("@/lib/auth/admin", () => ({
  setUserRole: setUserRoleMock,
  deleteUserAccount: deleteUserAccountMock,
}));

const userFindUniqueMock = vi.fn();
const userCreateMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: userFindUniqueMock, create: userCreateMock },
  },
}));

const { startRegistration, verifyRegistrationOtp, resendRegistrationOtp } =
  await import("@/app/register/actions");

function makeDetailsForm(overrides: Partial<Record<string, string>> = {}): FormData {
  const formData = new FormData();
  formData.set("name", overrides.name ?? "Jane Traveler");
  formData.set("phone", overrides.phone ?? "+1 555 0100");
  formData.set("email", overrides.email ?? "jane@example.com");
  formData.set("password", overrides.password ?? "correct-horse-battery");
  return formData;
}

afterEach(() => {
  vi.clearAllMocks();
});

test("startRegistration rejects when a User row already exists for that email", async () => {
  userFindUniqueMock.mockResolvedValue({ id: "existing-id" });

  const result = await startRegistration(makeDetailsForm());

  expect(result).toEqual({
    error: "An account with this email already exists. Try signing in instead.",
  });
  expect(signUpMock).not.toHaveBeenCalled();
});

test("startRegistration calls supabase signUp with name/phone in user_metadata", async () => {
  userFindUniqueMock.mockResolvedValue(null);
  signUpMock.mockResolvedValue({
    data: { user: { identities: [{ id: "identity-1" }] } },
    error: null,
  });

  const result = await startRegistration(makeDetailsForm());

  expect(result).toEqual({ success: true });
  expect(signUpMock).toHaveBeenCalledWith({
    email: "jane@example.com",
    password: "correct-horse-battery",
    options: { data: { name: "Jane Traveler", phone: "+1 555 0100" } },
  });
});

test("startRegistration treats an empty identities array as already registered", async () => {
  userFindUniqueMock.mockResolvedValue(null);
  signUpMock.mockResolvedValue({
    data: { user: { identities: [] } },
    error: null,
  });

  const result = await startRegistration(makeDetailsForm());

  expect(result).toEqual({
    error: "An account with this email already exists. Try signing in instead.",
  });
});

test("startRegistration returns an error when password is too short", async () => {
  userFindUniqueMock.mockResolvedValue(null);

  const result = await startRegistration(makeDetailsForm({ password: "short" }));

  expect(result).toEqual({ error: "Password must be at least 8 characters." });
  expect(signUpMock).not.toHaveBeenCalled();
});

test("startRegistration returns an error when supabase signUp fails", async () => {
  userFindUniqueMock.mockResolvedValue(null);
  signUpMock.mockResolvedValue({
    data: { user: null },
    error: { message: "Signup disabled" },
  });

  const result = await startRegistration(makeDetailsForm());

  expect(result).toEqual({ error: "Signup disabled" });
});

test("verifyRegistrationOtp sets role, creates the User row, and redirects on success", async () => {
  verifyOtpMock.mockResolvedValue({
    data: {
      user: {
        id: "auth-id-1",
        user_metadata: { name: "Jane Traveler", phone: "+1 555 0100" },
      },
    },
    error: null,
  });
  setUserRoleMock.mockResolvedValue(undefined);
  userCreateMock.mockResolvedValue({ id: "auth-id-1" });

  const formData = new FormData();
  formData.set("email", "jane@example.com");
  formData.set("token", "123456");

  await expect(verifyRegistrationOtp(formData)).rejects.toThrow(
    "NEXT_REDIRECT:/customer/my-trip"
  );

  expect(verifyOtpMock).toHaveBeenCalledWith({
    email: "jane@example.com",
    token: "123456",
    type: "signup",
  });
  expect(setUserRoleMock).toHaveBeenCalledWith("auth-id-1", "customer");
  expect(userCreateMock).toHaveBeenCalledWith({
    data: {
      id: "auth-id-1",
      name: "Jane Traveler",
      email: "jane@example.com",
      phone: "+1 555 0100",
      role: "customer",
      accountStatus: "active",
    },
  });
});

test("verifyRegistrationOtp returns an error without creating a User row on a bad code", async () => {
  verifyOtpMock.mockResolvedValue({
    data: { user: null },
    error: { message: "Token has expired" },
  });

  const formData = new FormData();
  formData.set("email", "jane@example.com");
  formData.set("token", "000000");

  const result = await verifyRegistrationOtp(formData);

  expect(result).toEqual({ error: "That code is incorrect or has expired." });
  expect(setUserRoleMock).not.toHaveBeenCalled();
  expect(userCreateMock).not.toHaveBeenCalled();
  expect(redirectMock).not.toHaveBeenCalled();
});

test("verifyRegistrationOtp rolls back the auth user if the Prisma insert fails", async () => {
  verifyOtpMock.mockResolvedValue({
    data: { user: { id: "auth-id-2", user_metadata: { name: "Jane" } } },
    error: null,
  });
  setUserRoleMock.mockResolvedValue(undefined);
  userCreateMock.mockRejectedValue(new Error("unique constraint"));

  const formData = new FormData();
  formData.set("email", "jane@example.com");
  formData.set("token", "123456");

  const result = await verifyRegistrationOtp(formData);

  expect(result).toEqual({
    error: "Something went wrong creating your account. Try again.",
  });
  expect(deleteUserAccountMock).toHaveBeenCalledWith("auth-id-2");
  expect(signOutMock).toHaveBeenCalled();
  expect(redirectMock).not.toHaveBeenCalled();
});

test("resendRegistrationOtp calls supabase auth.resend for a signup OTP", async () => {
  resendMock.mockResolvedValue({ error: null });

  const formData = new FormData();
  formData.set("email", "jane@example.com");

  const result = await resendRegistrationOtp(formData);

  expect(result).toEqual({ success: true });
  expect(resendMock).toHaveBeenCalledWith({
    type: "signup",
    email: "jane@example.com",
  });
});

test("resendRegistrationOtp returns an error when supabase resend fails", async () => {
  resendMock.mockResolvedValue({ error: { message: "Rate limited" } });

  const formData = new FormData();
  formData.set("email", "jane@example.com");

  const result = await resendRegistrationOtp(formData);

  expect(result).toEqual({ error: "Rate limited" });
});
