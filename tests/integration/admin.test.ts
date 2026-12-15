// tests/integration/admin.test.ts
// Requires a reachable Postgres database (DATABASE_URL/DIRECT_URL) with
// migrations applied, and a reachable Supabase Auth Admin API
// (NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY). Creates a real
// Supabase Auth user and `users` row, cleaned up in afterEach.
import { createClient } from "@supabase/supabase-js";
import { createUserWithRole } from "@/lib/auth/admin";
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

test("creates an auth user and a matching profile row with correct role metadata", async () => {
  const email = `admin-util-${Date.now()}@test.com`;
  const { id } = await createUserWithRole({
    email,
    name: "Test User",
    role: "staff",
    password: TEST_PASSWORD,
  });
  createdId = id;

  const profile = await prisma.user.findUniqueOrThrow({ where: { id } });
  expect(profile.role).toBe("staff");
  expect(profile.email).toBe(email);

  const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(id);
  expect(authUser.user?.app_metadata?.role).toBe("staff");
  expect(authUser.user?.user_metadata?.role).toBeUndefined();

  // The password path must produce an account that can actually sign in
  // with the given password — this is the whole point of accepting it.
  const anonClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
  const { data: signInData, error: signInError } =
    await anonClient.auth.signInWithPassword({ email, password: TEST_PASSWORD });
  expect(signInError).toBeNull();
  expect(signInData.user?.id).toBe(id);
}, 20000);
