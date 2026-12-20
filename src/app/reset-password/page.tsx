import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { Icon } from "@/components/shared/icon";
import { ResetPasswordForm } from "./reset-password-form";

/**
 * Landing page after `/auth/callback` exchanges the recovery code for a
 * session (see `requestPasswordReset`'s `redirectTo`). Gated on a session
 * here, server-side, rather than in `middleware.ts` — same reason
 * `/set-password` is: the session is a Supabase password-recovery session,
 * not a normal login, so it must never be redirected away by role.
 */
export default async function ResetPasswordPage(): Promise<JSX.Element> {
  const supabase = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-900/5">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <div className="rounded-2xl bg-gradient-to-br from-sky-600 to-teal-500 p-3 text-white shadow-md shadow-sky-600/20">
            <Icon name="compass" className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Choose a new password
            </h1>
          </div>
        </div>

        <ResetPasswordForm />
      </div>
    </main>
  );
}
