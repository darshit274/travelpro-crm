import { afterEach, expect, test, vi } from "vitest";

const resetPasswordForEmailMock = vi.fn(async () => ({ data: {}, error: null }));
const createServerSupabaseClientMock = vi.fn(async () => ({
  auth: { resetPasswordForEmail: resetPasswordForEmailMock },
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: createServerSupabaseClientMock,
}));

const { requestPasswordReset } = await import("@/app/forgot-password/actions");

afterEach(() => {
  vi.clearAllMocks();
});

test("requestPasswordReset calls resetPasswordForEmail with the right redirect", async () => {
  await requestPasswordReset("a@example.com");

  expect(resetPasswordForEmailMock).toHaveBeenCalledWith("a@example.com", {
    redirectTo: expect.stringContaining("/auth/callback?next=%2Freset-password"),
  });
});
