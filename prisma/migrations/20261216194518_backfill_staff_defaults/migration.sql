-- Data-only backfill migration (no schema change). Covers two gaps left by
-- the real invite flow and by the previous `add_account_status` migration:
--
-- 1. (Fix 3) Real staff invites never set `capacity`/`status` — only the
--    seed script's demo-only extra staff got `capacity: 5, status: 'Online'`
--    via a manual follow-up update. This backfills any existing staff row
--    (including the baseline seeded `staff@travelpro.demo`) that is missing
--    these defaults, so the Trip Managers page shows a populated card for
--    every staff member, not just the ones seeded after this branch.
UPDATE "public"."users"
SET "capacity" = 5, "status" = 'Online'
WHERE "role" = 'staff' AND "capacity" IS NULL;

-- 2. (Fix 4) `add_account_status` added `account_status` as
--    `NOT NULL DEFAULT 'invited'`, which retroactively marked every
--    pre-existing user — including already-active, password-created demo
--    accounts — as "invited". This backfills `account_status = 'active'`
--    for any `public.users` row whose corresponding `auth.users` row shows
--    the account already has a usable password (set directly via
--    `auth.admin.createUser`, as the demo seed does) or has already signed
--    in at least once. Rows with no matching `auth.users` entry (e.g. stray
--    rows left behind by integration test runs that never completed) are
--    left untouched by the join.
UPDATE "public"."users" u
SET "account_status" = 'active'
FROM auth.users au
WHERE u.id = au.id
  AND u."account_status" = 'invited'
  AND (
    au.last_sign_in_at IS NOT NULL
    OR (au.encrypted_password IS NOT NULL AND au.encrypted_password <> '')
  );
