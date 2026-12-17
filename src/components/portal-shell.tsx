"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/actions/sign-out";
import { branding } from "@/config/branding";
import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";
import type { NavPage } from "@/config/nav";

/**
 * Admin routes where the topbar search box is shown (Global Constraint):
 * Overview, Trips, and Customers only — hidden on Staff/Reports and on
 * every staff/customer portal route.
 */
const SEARCHABLE_PATHS = ["/admin/overview", "/admin/trips", "/admin/customers"];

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
  userAvatarUrl,
  userRole,
  children,
}: {
  badge: string;
  pages: NavPage[];
  userName: string;
  userAvatarUrl?: string | null;
  userRole: string;
  children: React.ReactNode;
}): JSX.Element {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const activePage = pages.find((page) => pathname?.startsWith(page.href));
  const pageTitle = activePage?.label ?? branding.appName;
  const showSearch = SEARCHABLE_PATHS.includes(pathname ?? "");
  const searchParamValue = searchParams?.get("q") ?? "";

  // The search input is buffered in local state rather than controlled
  // directly by `searchParams.get("q")`. `router.replace`/`push` are async
  // transitions — `useSearchParams` only reflects the new value once that
  // transition resolves server-side — so a directly-controlled input would
  // get reset to the stale value after every fast keystroke, corrupting
  // what the user typed. The URL update (and the server-filtered list that
  // depends on it) is debounced ~300ms behind the local, instant-feeling
  // input, and uses `router.replace` (not `push`) so it doesn't grow
  // browser history on every keystroke.
  const [searchValue, setSearchValue] = useState(searchParamValue);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Re-sync local state when `q` changes from outside this input — e.g.
  // browser back/forward, or landing on a different searchable page.
  useEffect(() => {
    setSearchValue(searchParamValue);
  }, [searchParamValue]);

  // Clear any pending debounce on unmount so it doesn't fire after the
  // component is gone.
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  function handleSearchChange(event: React.ChangeEvent<HTMLInputElement>): void {
    const value = event.target.value;
    setSearchValue(value);

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(() => {
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      if (value) {
        params.set("q", value);
      } else {
        params.delete("q");
      }
      const queryString = params.toString();
      router.replace(`${pathname ?? ""}${queryString ? `?${queryString}` : ""}`);
    }, 300);
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="sticky top-0 flex h-screen w-64 flex-col justify-between overflow-y-auto border-r border-slate-200 bg-white p-5">
        <div>
          <div className="mb-8 flex items-center gap-2.5 px-2">
            {branding.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={branding.logoUrl}
                alt=""
                width={32}
                height={32}
                className="h-8 w-8"
              />
            ) : (
              <div className="rounded-xl bg-sky-600 p-2 text-white">
                <Icon name="compass" className="h-5 w-5" />
              </div>
            )}
            <div>
              <span className="block font-extrabold leading-none text-slate-900">
                {branding.appName}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600">
                {badge}
              </span>
            </div>
          </div>

          <nav className="space-y-1.5">
            {pages.map((page) => {
              const isActive = pathname?.startsWith(page.href) ?? false;
              return (
                <Link
                  key={page.id}
                  href={page.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                    isActive
                      ? "bg-sky-50 text-sky-700"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon name={page.icon} className="h-4 w-4" />
                  <span>{page.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-2.5">
            <Avatar name={userName} avatarUrl={userAvatarUrl} sizeClassName="w-9 h-9" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-900">{userName}</p>
              <p className="truncate text-[11px] capitalize text-slate-500">{userRole}</p>
            </div>
            <form action={signOut}>
              <button
                type="submit"
                title="Logout"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <Icon name="log-out" className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md lg:px-6">
          <h1 className="truncate text-base font-extrabold text-slate-900 lg:text-lg">
            {pageTitle}
          </h1>
          {showSearch ? (
            <div className="hidden md:flex items-center bg-slate-100 px-3.5 py-2 rounded-xl w-60">
              <Icon name="search" className="w-4 h-4 text-slate-400 mr-2" />
              <input
                type="text"
                value={searchValue}
                onChange={handleSearchChange}
                placeholder="Search bookings, customers..."
                aria-label="Search bookings, customers"
                className="bg-transparent text-xs w-full focus:outline-none text-slate-700"
              />
            </div>
          ) : null}
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
