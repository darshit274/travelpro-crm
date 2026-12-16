// tests/integration/account-status.test.ts
// Requires a reachable Postgres database (DATABASE_URL/DIRECT_URL) with
// migrations applied, and a reachable Supabase Auth Admin API
// (NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY). Creates real
// Supabase Auth users and `users` rows, cleaned up in afterEach.
import { createClient } from "@supabase/supabase-js";
import { createUserWithRole } from "@/lib/auth/admin";
import { markAccountActive } from "@/lib/auth/account-status";
import { prisma } from "@/lib/prisma";

const TEST_PASSWORD = "TestPassword!23";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

let createdId: string | undefined;

afterEach(async () => {
  if (createdId) {
    await prisma.user.delete({ where: { id: createdId } }).catch(() => {});
    await supabaseAdmin.auth.admin.deleteUser(createdId).catch(() => {});
    createdId = undefined;
  }
});

test("markAccountActive sets accountStatus to active for an invited user", async () => {
  // Built directly (Supabase Admin `createUser` + a matching `users` row
  // with accountStatus: "invited") instead of via createUserWithRole's
  // email-less branch. That branch calls Supabase's real
  // `inviteUserByEmail`, which sends an actual email and is subject to this
  // shared project's email-send rate limit — hitting that here would make
  // this test flaky for reasons that have nothing to do with
  // markAccountActive. `createUser` with no password sends no email, so the
  // resulting row is identical in shape to what createUserWithRole(no
  // password) would have produced.
  const email = `account-status-invited-${Date.now()}@example.com`;
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    email_confirm: true,
    app_metadata: { role: "staff" },
  });
  if (error || !data.user) {
    throw new Error(`Failed to create auth user: ${error?.message ?? "unknown error"}`);
  }
  const id = data.user.id;
  createdId = id;
  await prisma.user.create({
    data: { id, name: "Invited User", email, role: "staff", accountStatus: "invited" },
  });

  const before = await prisma.user.findUniqueOrThrow({ where: { id } });
  expect(before.accountStatus).toBe("invited");

  await markAccountActive(id);

  const after = await prisma.user.findUniqueOrThrow({ where: { id } });
  expect(after.accountStatus).toBe("active");
}, 20000);

test("markAccountActive is a harmless no-op on an already-active user", async () => {
  const email = `account-status-active-${Date.now()}@test.com`;
  const { id } = await createUserWithRole({
    email,
    name: "Active User",
    role: "staff",
    password: TEST_PASSWORD,
  });
  createdId = id;

  const before = await prisma.user.findUniqueOrThrow({ where: { id } });
  expect(before.accountStatus).toBe("active");

  await expect(markAccountActive(id)).resolves.toBeUndefined();
  let current = await prisma.user.findUniqueOrThrow({ where: { id } });
  expect(current.accountStatus).toBe("active");

  await expect(markAccountActive(id)).resolves.toBeUndefined();
  current = await prisma.user.findUniqueOrThrow({ where: { id } });
  expect(current.accountStatus).toBe("active");
}, 20000);
