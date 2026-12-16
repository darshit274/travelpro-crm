import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionRole, type UserRole } from "@/lib/auth/roles";
import { createUserWithRole } from "@/lib/auth/admin";

interface InviteRequestBody {
  email: string;
  name: string;
  role: UserRole;
}

/**
 * Staff/admin-provisioned account creation. Customers never self-register
 * (see Task 3/7's design decision) — this endpoint is the only way new
 * accounts get created, and it always goes through Supabase's real
 * invite-email flow (`createUserWithRole` is called WITHOUT `password`),
 * since the recipient must set their own password via the emailed link.
 *
 * Authorization matrix:
 *  - unauthenticated caller                        -> 401
 *  - customer caller (any invite)                   -> 403
 *  - staff caller inviting anything but "customer"   -> 403
 *  - staff caller inviting "customer"                -> 201
 *  - admin caller inviting "staff" or "customer"      -> 201
 *  - admin caller inviting "admin"                    -> 403 (admin
 *    accounts are not self-serve-created in v1)
 */
export async function POST(request: Request): Promise<Response> {
  const supabase = await createServerSupabaseClient();
  const callerRole = await getSessionRole(supabase);

  if (!callerRole) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { email, name, role } = (await request.json()) as InviteRequestBody;

  if (callerRole === "customer") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  if (callerRole === "staff" && role !== "customer") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  if (callerRole === "admin" && role === "admin") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await createUserWithRole({ email, name, role });

  return Response.json({ id }, { status: 201 });
}
