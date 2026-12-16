import { prisma } from "@/lib/prisma";

/**
 * Flips an invited user's account to active.
 *
 * Uses `updateMany` (not `update`) because the `where` clause includes a
 * non-unique-key condition (`accountStatus: "invited"`), so this is a
 * harmless no-op — not an error — when the user is already active or does
 * not exist.
 */
export async function markAccountActive(userId: string): Promise<void> {
  await prisma.user.updateMany({
    where: { id: userId, accountStatus: "invited" },
    data: { accountStatus: "active" },
  });
}
