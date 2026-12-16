import { afterEach, expect, test, vi } from "vitest";

const createServerSupabaseClientMock = vi.fn(async () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: createServerSupabaseClientMock,
}));

const getSessionRoleMock = vi.fn();
vi.mock("@/lib/auth/roles", () => ({
  getSessionRole: getSessionRoleMock,
}));

const createUserWithRoleMock = vi.fn(
  async (_params: { email: string; name: string; role: string; password?: string }) => ({
    id: "new-user-id",
  })
);
vi.mock("@/lib/auth/admin", () => ({
  createUserWithRole: createUserWithRoleMock,
}));

const { POST } = await import("@/app/api/users/invite/route");

function makeRequest(body: Record<string, unknown>): Request {
  return new Request("http://localhost/api/users/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

afterEach(() => {
  vi.clearAllMocks();
});

test("unauthenticated caller gets 401", async () => {
  getSessionRoleMock.mockResolvedValue(null);

  const res = await POST(
    makeRequest({ email: "new@example.com", name: "New Person", role: "customer" })
  );

  expect(res.status).toBe(401);
  expect(createUserWithRoleMock).not.toHaveBeenCalled();
});

test("customer caller gets 403", async () => {
  getSessionRoleMock.mockResolvedValue("customer");

  const res = await POST(
    makeRequest({ email: "new@example.com", name: "New Person", role: "customer" })
  );

  expect(res.status).toBe(403);
  expect(createUserWithRoleMock).not.toHaveBeenCalled();
});

test("staff inviting role=staff gets 403", async () => {
  getSessionRoleMock.mockResolvedValue("staff");

  const res = await POST(
    makeRequest({ email: "new@example.com", name: "New Person", role: "staff" })
  );

  expect(res.status).toBe(403);
  expect(createUserWithRoleMock).not.toHaveBeenCalled();
});

test("staff inviting role=customer gets 201", async () => {
  getSessionRoleMock.mockResolvedValue("staff");

  const res = await POST(
    makeRequest({ email: "new@example.com", name: "New Person", role: "customer" })
  );

  expect(res.status).toBe(201);
  expect(createUserWithRoleMock).toHaveBeenCalledWith({
    email: "new@example.com",
    name: "New Person",
    role: "customer",
  });
  // Must never pass a password — this is the real invite-email path.
  expect(createUserWithRoleMock.mock.calls[0][0]).not.toHaveProperty("password");
});

test("admin inviting role=staff gets 201", async () => {
  getSessionRoleMock.mockResolvedValue("admin");

  const res = await POST(
    makeRequest({ email: "new-staff@example.com", name: "New Staff", role: "staff" })
  );

  expect(res.status).toBe(201);
  expect(createUserWithRoleMock).toHaveBeenCalledWith({
    email: "new-staff@example.com",
    name: "New Staff",
    role: "staff",
  });
});

test("admin inviting role=customer gets 201", async () => {
  getSessionRoleMock.mockResolvedValue("admin");

  const res = await POST(
    makeRequest({ email: "new-cust@example.com", name: "New Customer", role: "customer" })
  );

  expect(res.status).toBe(201);
  expect(createUserWithRoleMock).toHaveBeenCalled();
});

test("admin inviting role=admin gets 403", async () => {
  getSessionRoleMock.mockResolvedValue("admin");

  const res = await POST(
    makeRequest({ email: "new-admin@example.com", name: "New Admin", role: "admin" })
  );

  expect(res.status).toBe(403);
  expect(createUserWithRoleMock).not.toHaveBeenCalled();
});
