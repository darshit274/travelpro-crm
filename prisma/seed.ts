// prisma/seed.ts
//
// Creates the three baseline demo accounts used by the public demo
// subdomain. These are the only accounts in the whole plan with a fixed,
// known password (set directly, not via Supabase's invite-email flow) —
// see README.md for why, and never reuse this password in a real client
// deployment.
//
// Run with `npx prisma db seed` (wired up via the `prisma.seed` entry in
// package.json).
import { createUserWithRole } from "../src/lib/auth/admin";
import { prisma } from "../src/lib/prisma";
import type { UserRole } from "../src/lib/auth/roles";

// Fixed demo password for all three accounts. Demo-only — see README.md.
const DEMO_PASSWORD = "TravelProDemo!23";

const DEMO_ACCOUNTS: Array<{ email: string; name: string; role: UserRole }> = [
  { email: "admin@travelpro.demo", name: "Alex Morgan", role: "admin" },
  { email: "staff@travelpro.demo", name: "Elena Rostova", role: "staff" },
  { email: "customer@travelpro.demo", name: "Sarah Jenkins", role: "customer" },
];

async function main() {
  if (process.env.SEED_DEMO_ACCOUNTS !== "true") {
    console.log(
      "Skipping demo account seeding: SEED_DEMO_ACCOUNTS is not set to " +
        '"true". This guard exists so that `prisma migrate reset` (which ' +
        "auto-runs this seed script) cannot silently plant the known-" +
        "password demo accounts into a real, per-client deployment's " +
        "database. Set SEED_DEMO_ACCOUNTS=true in the environment to run " +
        "this seed on the intended public demo project."
    );
    return;
  }

  for (const account of DEMO_ACCOUNTS) {
    // Idempotency: `npx prisma db seed` is a realistic thing to run more
    // than once in development, and `createUserWithRole` would otherwise
    // fail (or worse, duplicate state) on a second run. Since the `users`
    // row's `email` column is unique, an existing row is a reliable signal
    // that the account was already seeded — skip it and log rather than
    // erroring out or attempting to re-create it.
    const existing = await prisma.user.findUnique({
      where: { email: account.email },
    });

    if (existing) {
      console.log(`Skipping ${account.email} — already seeded.`);
      continue;
    }

    await createUserWithRole({
      email: account.email,
      name: account.name,
      role: account.role,
      password: DEMO_PASSWORD,
    });
    console.log(`Seeded ${account.email} (${account.role}).`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
