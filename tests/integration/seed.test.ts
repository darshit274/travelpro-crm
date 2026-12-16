// tests/integration/seed.test.ts
// Requires a reachable Postgres database (DATABASE_URL/DIRECT_URL) with
// migrations applied, and a reachable Supabase Auth Admin API
// (NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY). Does NOT create or
// clean up the demo accounts itself — run `npx prisma db seed` first. The
// seed script is idempotent, so running it repeatedly before this test is
// safe.
import { prisma } from "@/lib/prisma";

test("seeding creates the three demo accounts with correct roles", async () => {
  const admin = await prisma.user.findUnique({ where: { email: "admin@travelpro.demo" } });
  const staff = await prisma.user.findUnique({ where: { email: "staff@travelpro.demo" } });
  const customer = await prisma.user.findUnique({ where: { email: "customer@travelpro.demo" } });
  expect(admin?.role).toBe("admin");
  expect(staff?.role).toBe("staff");
  expect(customer?.role).toBe("customer");
});
