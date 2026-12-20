import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getSessionRole, ROLE_HOME_PATH, type UserRole } from "@/lib/auth/roles";

const PORTAL_PREFIXES: Record<UserRole, string> = {
  admin: "/admin",
  staff: "/staff",
  customer: "/customer",
};

const PORTAL_ROLES = Object.keys(PORTAL_PREFIXES) as UserRole[];

/**
 * Role-based route guard for the three portals plus `/login`.
 *
 * Builds a Supabase client bound to the request/response cookie jars (the
 * `next/headers` `cookies()` client from Task 3 only works in Server
 * Components/Route Handlers, not middleware) and resolves the role via the
 * same `getSessionRole` used everywhere else, so the rules below are the
 * single source of truth for who can see what:
 *  - unauthenticated + a portal route -> `/login`
 *  - authenticated + the wrong portal's route -> their own `ROLE_HOME_PATH`
 *  - authenticated + `/login` or `/register` -> their own `ROLE_HOME_PATH`
 *
 * `/reset-password` is deliberately NOT gated here, by role or otherwise:
 * the session on that page is a Supabase password-recovery session (from
 * `/auth/callback`'s `exchangeCodeForSession`/`verifyOtp`), not a normal
 * login, and it still resolves to the account's real role via
 * `getSessionRole` — redirecting it away like `/login` would bounce the
 * user to their portal home before they can set the new password. The
 * page itself requires a session (mirroring `/set-password`), so it's
 * intentionally excluded from `config.matcher` below.
 */
export default async function middleware(
  request: NextRequest
): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const role = await getSessionRole(supabase);
  const { pathname } = request.nextUrl;

  if (
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/forgot-password"
  ) {
    if (role) {
      return NextResponse.redirect(new URL(ROLE_HOME_PATH[role], request.url));
    }
    return response;
  }

  const matchedPortal = PORTAL_ROLES.find((portalRole) =>
    pathname.startsWith(PORTAL_PREFIXES[portalRole])
  );

  if (matchedPortal) {
    if (!role) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (role !== matchedPortal) {
      return NextResponse.redirect(new URL(ROLE_HOME_PATH[role], request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/staff/:path*",
    "/customer/:path*",
    "/login",
    "/register",
    "/forgot-password",
  ],
};
