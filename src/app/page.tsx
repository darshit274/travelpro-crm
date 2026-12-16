import { redirect } from "next/navigation";

/**
 * Bare `/` has no page of its own — every real destination is a portal
 * route or `/login`. Send visitors to `/login`, which itself redirects
 * signed-in users on to their role's home page (see `src/middleware.ts`).
 */
export default function RootPage(): never {
  redirect("/login");
}
