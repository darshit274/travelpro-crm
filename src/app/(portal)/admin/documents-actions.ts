"use server";

import { randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit/log";

/**
 * Service-role Supabase client for uploading to the private `documents`
 * bucket — same pattern as `src/lib/auth/admin.ts`'s `createAdminClient`,
 * duplicated here since that one isn't exported.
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

async function getAdminCaller(): Promise<{ id: string; email: string } | null> {
  const supabase = await createServerSupabaseClient();
  const role = await getSessionRole(supabase);
  if (role !== "admin") {
    return null;
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }
  return { id: user.id, email: user.email ?? "unknown" };
}

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ["pdf", "jpg", "jpeg", "png", "webp"];

function extensionOf(filename: string): string {
  return filename.includes(".") ? filename.split(".").pop()!.toLowerCase() : "";
}

/**
 * Keeps only characters safe in a storage path, so an uploaded filename
 * like `my ticket (final)!.pdf` can never inject path segments or odd
 * characters into the object key.
 */
function sanitizeFilename(filename: string): string {
  return filename.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "");
}

export async function uploadDocument(
  bookingId: string,
  type: "flight" | "hotel" | "excursion",
  title: string,
  formData: FormData
): Promise<{ error: string } | { success: true }> {
  const caller = await getAdminCaller();
  if (!caller) {
    return { error: "Forbidden" };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a file to upload." };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return { error: "File is too large (max 10MB)." };
  }

  const extension = extensionOf(file.name);
  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    return { error: `Unsupported file type. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}.` };
  }

  const path = `bookings/${bookingId}/${randomUUID()}-${sanitizeFilename(file.name)}`;

  const admin = createAdminClient();
  const { data, error } = await admin.storage.from("documents").upload(path, file);

  if (error || !data) {
    return { error: "Upload failed. Try again." };
  }

  try {
    await prisma.document.create({
      data: {
        bookingId,
        type,
        title,
        fileUrl: data.path,
        uploadedBy: caller.id,
      },
    });
  } catch {
    // The storage object would otherwise be orphaned with no Document row
    // pointing at it.
    await admin.storage.from("documents").remove([data.path]);
    return { error: "Upload failed. Try again." };
  }

  await recordAudit({
    actorId: caller.id,
    actorName: caller.email,
    action: "document.upload",
    entityType: "booking",
    entityId: bookingId,
    summary: `Uploaded ${title}`,
  });

  return { success: true };
}
