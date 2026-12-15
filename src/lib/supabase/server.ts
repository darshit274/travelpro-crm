import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-side Supabase client, for use in Server Components and Route
 * Handlers. Reads/writes the auth session via Next.js's cookie store so the
 * server sees the same session the browser client wrote.
 */
export async function createServerSupabaseClient(): Promise<SupabaseClient> {
  const cookieStore = cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component, where cookies can't be
            // written. Safe to ignore as long as middleware refreshes the
            // session on navigation.
          }
        },
      },
    }
  );
}
