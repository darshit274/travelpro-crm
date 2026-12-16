import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { branding } from "@/config/branding";
import { SetPasswordForm } from "./set-password-form";

/**
 * Landing page after `/auth/callback` exchanges the invite code for a
 * session. Defensive guard mirrors `(portal)/layout.tsx`: a direct,
 * sessionless visit bounces to `/login` rather than rendering the form.
 */
export default async function SetPasswordPage(): Promise<JSX.Element> {
  const supabase = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm rounded-lg border border-gray-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center gap-2">
          {branding.logoUrl ? (
            // Plain <img>, not next/image: the logo URL is a per-deployment
            // env var, so its domain isn't known ahead of time to configure
            // in next.config's remote image patterns.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={branding.logoUrl}
              alt={branding.appName}
              width={48}
              height={48}
            />
          ) : null}
          <h1 className="text-xl font-semibold text-gray-900">
            Set your password for {branding.appName}
          </h1>
        </div>

        <SetPasswordForm />
      </div>
    </main>
  );
}
