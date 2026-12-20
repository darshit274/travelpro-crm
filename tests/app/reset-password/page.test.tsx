// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const redirectMock = vi.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`);
});
vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

const getUserMock = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: getUserMock },
  })),
}));

const { default: ResetPasswordPage } = await import("@/app/reset-password/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("redirects to /login when there is no session (direct visit, no recovery link followed)", async () => {
  getUserMock.mockResolvedValue({ data: { user: null } });

  await expect(ResetPasswordPage()).rejects.toThrow("REDIRECT:/login");
});

test("renders the reset-password form when a recovery session exists", async () => {
  getUserMock.mockResolvedValue({ data: { user: { id: "user-1" } } });

  render(await ResetPasswordPage());

  expect(screen.getByRole("button", { name: /reset password/i })).toBeInTheDocument();
});
