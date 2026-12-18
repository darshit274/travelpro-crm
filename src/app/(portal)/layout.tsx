import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";
import { navConfig } from "@/config/nav";
import { PortalShell } from "@/components/portal-shell";

/**
 * Shared shell for all three portals (`/admin/*`, `/staff/*`,
 * `/customer/*`) — a route group so it doesn't add a `/portal` path
 * segment to any URL. Reads the real session server-side (this is a Server
 * Component, so it can use Task 3's `next/headers`-based Supabase client,
 * unlike the middleware's request-bound one) and passes nav + user data
 * down to the interactive `PortalShell`.
 *
 * `src/middleware.ts` (Task 7) already redirects unauthenticated/
 * wrong-portal requests before they reach here, so the guard below is a
 * defensive fallback, not the primary gate.
 */
export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<JSX.Element> {
  const supabase = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const role = await getSessionRole(supabase);

  if (!user || !role) {
    redirect("/login");
  }

  const profile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { name: true, avatarUrl: true, staffRank: true },
  });

  const { badge, pages: basePages } = navConfig[role];
  const pages =
    role === "staff" && profile?.staffRank === "senior"
      ? [...basePages, { id: "team-overview", label: "Team Overview", href: "/staff/team-overview", icon: "users" as const }]
      : basePages;

  return (
    <PortalShell
      badge={badge}
      pages={pages}
      userName={profile?.name ?? user.email ?? "Unknown user"}
      userAvatarUrl={profile?.avatarUrl}
      userRole={role}
    >
      {children}
    </PortalShell>
  );
}
