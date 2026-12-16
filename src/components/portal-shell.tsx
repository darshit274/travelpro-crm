"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/actions/sign-out";
import { branding } from "@/config/branding";
import type { NavPage } from "@/config/nav";

/**
 * Interactive sidebar + topbar shell shared by all three portals.
 *
 * A Client Component (needs `usePathname` to highlight the active link and
 * derive the topbar title) rendered by the Server Component layout
 * (`src/app/(portal)/layout.tsx`), which is the one that can read the real
 * session via Task 3's `next/headers`-based Supabase client. Session-derived
 * values (`userName`, `userRole`) are passed in as props rather than
 * re-fetched here.
 */
export function PortalShell({
  badge,
  pages,
  userName,
  userRole,
  children,
}: {
  badge: string;
  pages: NavPage[];
  userName: string;
  userRole: string;
  children: React.ReactNode;
}): JSX.Element {
  const pathname = usePathname();
  const activePage = pages.find((page) => pathname?.startsWith(page.href));
  const pageTitle = activePage?.label ?? branding.appName;

  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside className="flex w-64 flex-shrink-0 flex-col border-r border-gray-200 bg-white">
        <div className="flex items-center gap-2 border-b border-gray-200 p-4">
          {branding.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={branding.logoUrl}
              alt=""
              width={32}
              height={32}
              className="h-8 w-8"
            />
          ) : null}
          <div>
            <p className="text-sm font-semibold text-gray-900">
              {branding.appName}
            </p>
            <p className="text-xs text-gray-500">{badge}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-2">
          {pages.map((page) => {
            const isActive = pathname?.startsWith(page.href) ?? false;
            return (
              <Link
                key={page.id}
                href={page.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm ${
                  isActive
                    ? "font-medium"
                    : "text-gray-700 hover:bg-gray-50"
                }`}
                style={
                  isActive
                    ? { backgroundColor: `${branding.primaryColor}1a`, color: branding.primaryColor }
                    : undefined
                }
              >
                <span aria-hidden="true">{page.icon}</span>
                <span>{page.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-gray-200 p-4">
          <p className="text-sm font-medium text-gray-900">{userName}</p>
          <p className="text-xs capitalize text-gray-500">{userRole}</p>
          <form action={signOut} className="mt-3">
            <button
              type="submit"
              className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="border-b border-gray-200 bg-white px-6 py-4">
          <h1 className="text-lg font-semibold text-gray-900">{pageTitle}</h1>
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
