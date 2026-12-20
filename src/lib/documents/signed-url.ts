import { createClient } from "@supabase/supabase-js";

/**
 * Service-role Supabase client for signing document URLs — these pages
 * are Server Components with no end-user Supabase session, so the
 * service-role client is used directly (no user auth round-trip needed
 * to sign a URL for a file the caller is already authorized to see).
 */
function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

/**
 * Signs a storage path in the private "documents" bucket for one hour.
 * Returns `null` on failure rather than throwing, so a signing error
 * degrades to a disabled-looking link instead of breaking the whole page.
 *
 * A `path` that's already a full `http(s)://` URL is passed straight
 * through: pre-Task-13 seed rows store a full URL in `fileUrl` (there was
 * no real storage object to point at yet), and signing that as if it were
 * a bucket object key would always fail.
 */
export async function getSignedDocumentUrl(path: string): Promise<string | null> {
  if (/^https?:\/\//.test(path)) {
    return path;
  }

  const admin = createAdminClient();
  const { data, error } = await admin.storage.from("documents").createSignedUrl(path, 3600);
  if (error || !data) {
    return null;
  }
  return data.signedUrl;
}
