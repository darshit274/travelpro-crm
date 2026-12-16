import { afterEach, expect, test, vi } from "vitest";

const exchangeCodeForSessionMock = vi.fn();
const createServerSupabaseClientMock = vi.fn(async () => ({
  auth: { exchangeCodeForSession: exchangeCodeForSessionMock },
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
