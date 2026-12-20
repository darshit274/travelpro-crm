import { afterEach, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";

// Middleware can't use the Task 3 `next/headers`-based client (middleware
// has no access to that cookie API), so it builds its own via
// `@supabase/ssr`'s `createServerClient`. That real client needs live
// Supabase env vars to construct, which aren't set in the unit test
// environment — and since `getSessionRole` is mocked below anyway, the
// client object it would act on is never actually used. Mock the
// constructor itself so these tests exercise only the routing logic.
vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({ auth: {} })),
}));

const getSessionRoleMock = vi.fn();
vi.mock("@/lib/auth/roles", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/auth/roles")>(
      "@/lib/auth/roles"
    );
  return { ...actual, getSessionRole: getSessionRoleMock };
});

const { default: middleware } = await import("@/middleware");

function makeRequest(pathname: string): NextRequest {
  return new NextRequest(new URL(pathname, "http://localhost:3000"));
}

afterEach(() => {
  vi.clearAllMocks();
});

test("unauthenticated request to /admin/overview redirects to /login", async () => {
  getSessionRoleMock.mockResolvedValue(null);

  const response = await middleware(makeRequest("/admin/overview"));

  expect(response.headers.get("location")).toBe("http://localhost:3000/login");
});

test("customer session hitting /admin/overview redirects to /customer/my-trip (not /login)", async () => {
  getSessionRoleMock.mockResolvedValue("customer");

  const response = await middleware(makeRequest("/admin/overview"));

  expect(response.headers.get("location")).toBe(
    "http://localhost:3000/customer/my-trip"
  );
});

test("staff session hitting /staff/my-trips is allowed through", async () => {
  getSessionRoleMock.mockResolvedValue("staff");

  const response = await middleware(makeRequest("/staff/my-trips"));

  expect(response.headers.get("location")).toBeNull();
});

test("authenticated session hitting /login redirects to that role's home path", async () => {
  getSessionRoleMock.mockResolvedValue("admin");

  const response = await middleware(makeRequest("/login"));

  expect(response.headers.get("location")).toBe(
    "http://localhost:3000/admin/overview"
  );
});

test("unauthenticated request to /login is allowed through", async () => {
  getSessionRoleMock.mockResolvedValue(null);

  const response = await middleware(makeRequest("/login"));

  expect(response.headers.get("location")).toBeNull();
});

test("authenticated session hitting /register redirects to that role's home path", async () => {
  getSessionRoleMock.mockResolvedValue("customer");

  const response = await middleware(makeRequest("/register"));

  expect(response.headers.get("location")).toBe(
    "http://localhost:3000/customer/my-trip"
  );
});

test("unauthenticated request to /register is allowed through", async () => {
  getSessionRoleMock.mockResolvedValue(null);

  const response = await middleware(makeRequest("/register"));

  expect(response.headers.get("location")).toBeNull();
});

test("middleware treats /forgot-password like /login (public, redirects away if signed in)", async () => {
  getSessionRoleMock.mockResolvedValue("customer");

  const response = await middleware(makeRequest("/forgot-password"));

  expect(response.headers.get("location")).toBe(
    "http://localhost:3000/customer/my-trip"
  );
});

test("authenticated session hitting /reset-password is allowed through (it's a recovery session, not a normal login)", async () => {
  getSessionRoleMock.mockResolvedValue("customer");

  const response = await middleware(makeRequest("/reset-password"));

  expect(response.headers.get("location")).toBeNull();
});

test("unauthenticated request to /forgot-password is allowed through", async () => {
  getSessionRoleMock.mockResolvedValue(null);

  const response = await middleware(makeRequest("/forgot-password"));

  expect(response.headers.get("location")).toBeNull();
});

test("unauthenticated request to /reset-password is allowed through", async () => {
  getSessionRoleMock.mockResolvedValue(null);

  const response = await middleware(makeRequest("/reset-password"));

  expect(response.headers.get("location")).toBeNull();
});
