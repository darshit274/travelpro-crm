/**
 * One-time setup script: creates the private "documents" Storage bucket
 * used by `uploadDocument` (Task 13). Not imported by app code — run once
 * via `npx tsx prisma/setup-storage.ts`.
 */
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);

async function main() {
  const { error } = await supabase.storage.createBucket("documents", { public: false });
  if (error) {
    console.error("Failed to create bucket:", error.message);
    process.exit(1);
  }
  console.log("Created private 'documents' bucket.");
}

main();
