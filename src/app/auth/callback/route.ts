import type { EmailOtpType } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const ALLOWED_NEXT_PATHS = ["/set-password", "/reset-password"];

/**
 * Supabase invite/magic-link/password-recovery redirect target. Supabase's
 * own docs note that PKCE isn't supported for
 * `auth.admin.inviteUserByEmail` — an invite email sends the user here with
 * `?token_hash=...&type=invite` instead of a `?code=` param, so
 * `token_hash`/`type` are checked first. The `code` path is kept too (and
 * tried as a fallback) so this route stays correct for any other Supabase
 * flow that does use PKCE (e.g. a magic link, or `resetPasswordForEmail`'s
 * recovery link), rather than assuming only one flow is ever in play.
 *
 * On success, redirects to `next` when it's one of `ALLOWED_NEXT_PATHS`
 * (never an arbitrary open-redirect target), defaulting to `/set-password`
 * — the invite flow's own destination, where the user picks a password and
 * `accountStatus` actually flips to `"active"`. `requestPasswordReset`
 * passes `next=/reset-password` so a recovery link lands there instead.
 *
 * Any failure — neither param present, or a failed exchange/verification
 * (expired/used link) — bounces to `/login` rather than surfacing an error
 * page here.
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  // Each Supabase email template hardcodes its own literal type (the
  // "Invite user" template's link uses type=invite, "Confirm signup" uses
  // type=signup, etc. — there is no {{ .Type }} template variable). Pass
  // through whatever value arrives rather than hardcoding "invite", since
  // other OTP-based flows reuse this same callback route.
  const type = url.searchParams.get("type");
  const code = url.searchParams.get("code");
  const requestedNext = url.searchParams.get("next");
  const next = ALLOWED_NEXT_PATHS.includes(requestedNext ?? "")
    ? requestedNext!
    : "/set-password";

  const supabase = await createServerSupabaseClient();

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type: type as EmailOtpType,
      token_hash: tokenHash,
    });

    if (error) {
      return Response.redirect(new URL("/login", request.url));
    }

    return Response.redirect(new URL(next, request.url));
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      return Response.redirect(new URL("/login", request.url));
    }

    return Response.redirect(new URL(next, request.url));
  }

  return Response.redirect(new URL("/login", request.url));
}
