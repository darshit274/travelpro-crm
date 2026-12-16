import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * Supabase invite/magic-link redirect target. The invite email (see
 * `createUserWithRole`'s `redirectTo`) points here with a `code` query
 * param; this exchanges it for a real session cookie, then hands off to
 * `/set-password` where the user picks a password and `accountStatus`
 * actually flips to `"active"`.
 *
 * Any failure — missing code, or a failed exchange (expired/used link) —
 * bounces to `/login` rather than surfacing an error page here.
 */
export async function GET(request: Request): Promise<Response> {
  const code = new URL(request.url).searchParams.get("code");

  if (!code) {
    return Response.redirect(new URL("/login", request.url));
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return Response.redirect(new URL("/login", request.url));
  }

  return Response.redirect(new URL("/set-password", request.url));
}
