import { afterEach, expect, test, vi } from "vitest";

const exchangeCodeForSessionMock = vi.fn();
const verifyOtpMock = vi.fn();
const createServerSupabaseClientMock = vi.fn(async () => ({
  auth: {
    exchangeCodeForSession: exchangeCodeForSessionMock,
    verifyOtp: verifyOtpMock,
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: createServerSupabaseClientMock,
}));

const { GET } = await import("@/app/auth/callback/route");

function makeRequest(search: string): Request {
  return new Request(`http://localhost/auth/callback${search}`);
}

afterEach(() => {
  vi.clearAllMocks();
});

test("exchanges the code for a session and redirects to /set-password", async () => {
  exchangeCodeForSessionMock.mockResolvedValue({ data: {}, error: null });

  const res = await GET(makeRequest("?code=abc"));

  expect(exchangeCodeForSessionMock).toHaveBeenCalledWith("abc");
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toContain("/set-password");
});

test("redirects to the whitelisted next param (/reset-password) after a successful code exchange", async () => {
  exchangeCodeForSessionMock.mockResolvedValue({ data: {}, error: null });

  const res = await GET(makeRequest("?code=abc&next=%2Freset-password"));

  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toContain("/reset-password");
});

test("ignores a next param that isn't whitelisted and falls back to /set-password", async () => {
  exchangeCodeForSessionMock.mockResolvedValue({ data: {}, error: null });

  const res = await GET(makeRequest("?code=abc&next=https://evil.example.com"));

  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toContain("/set-password");
});

test("redirects to /login with no code exchange attempted when there's no code param", async () => {
  const res = await GET(makeRequest(""));

  expect(exchangeCodeForSessionMock).not.toHaveBeenCalled();
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toContain("/login");
});

test("redirects to /login when the code exchange fails", async () => {
  exchangeCodeForSessionMock.mockResolvedValue({
    data: {},
    error: { message: "invalid code" },
  });

  const res = await GET(makeRequest("?code=bad"));

  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toContain("/login");
});

test("verifies a token_hash/type pair (the real invite-email shape) and redirects to /set-password", async () => {
  verifyOtpMock.mockResolvedValue({ data: {}, error: null });

  const res = await GET(makeRequest("?token_hash=abc123&type=invite"));

  expect(verifyOtpMock).toHaveBeenCalledWith({
    type: "invite",
    token_hash: "abc123",
  });
  expect(exchangeCodeForSessionMock).not.toHaveBeenCalled();
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toContain("/set-password");
});

test("redirects to /login when verifyOtp fails", async () => {
  verifyOtpMock.mockResolvedValue({
    data: {},
    error: { message: "expired or used link" },
  });

  const res = await GET(makeRequest("?token_hash=abc123&type=invite"));

  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toContain("/login");
});

test("prefers token_hash over code when both are present", async () => {
  verifyOtpMock.mockResolvedValue({ data: {}, error: null });

  const res = await GET(makeRequest("?token_hash=abc123&type=invite&code=abc"));

  expect(verifyOtpMock).toHaveBeenCalled();
  expect(exchangeCodeForSessionMock).not.toHaveBeenCalled();
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toContain("/set-password");
});
