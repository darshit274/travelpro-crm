import { timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email/send";

/**
 * Authenticates a cron request against `CRON_SECRET` via a
 * constant-time comparison (a plain `===` on secrets risks a timing
 * side-channel). The length check first avoids `timingSafeEqual`
 * throwing on mismatched buffer lengths.
 */
function isAuthorized(request: Request): boolean {
  const header = request.headers.get("Authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : header;
  const secret = process.env.CRON_SECRET ?? "";

  if (!secret || token.length !== secret.length) {
    return false;
  }

  return timingSafeEqual(Buffer.from(token), Buffer.from(secret));
}

/**
 * Emails every customer with a checkpoint due in the next 24 hours that
 * hasn't already been completed or reminded about, then marks it so a
 * later run never double-sends. Each checkpoint is atomically claimed
 * with a conditional `updateMany` (`reminderSentAt: null` in the `where`)
 * before sending: two overlapping invocations racing on the same
 * `findMany` result can't both win the claim, so only one of them ever
 * emails that checkpoint. A failed send releases the claim so the next
 * run retries it.
 */
async function sendDueReminders(): Promise<number> {
  const now = new Date();
  const checkpoints = await prisma.checkpoint.findMany({
    where: {
      isCompleted: false,
      reminderSentAt: null,
      scheduledTime: { gte: now, lte: new Date(now.getTime() + 24 * 60 * 60 * 1000) },
      // Checkpoint isn't a soft-delete model itself, so the Prisma Client
      // Extension on `prisma` (src/lib/prisma.ts) never sees this query —
      // a checkpoint on a soft-deleted booking needs its own exclusion
      // here, or a reminder goes out about a trip that no longer exists.
      booking: { deletedAt: null },
    },
    include: { booking: { include: { customer: true } } },
  });

  let sent = 0;

  for (const checkpoint of checkpoints) {
    const claim = await prisma.checkpoint.updateMany({
      where: { id: checkpoint.id, reminderSentAt: null },
      data: { reminderSentAt: new Date() },
    });

    if (claim.count === 0) {
      continue;
    }

    try {
      await sendEmail({
        to: checkpoint.booking.customer.email,
        subject: "Upcoming checkpoint reminder",
        html: `<p>Reminder: ${checkpoint.taskDescription}</p>`,
      });
      sent += 1;
    } catch {
      await prisma.checkpoint.updateMany({
        where: { id: checkpoint.id },
        data: { reminderSentAt: null },
      });
    }
  }

  return sent;
}

/**
 * Invoked by an external scheduler. Vercel Cron sends `GET`; `POST` is
 * kept too for any other scheduler or manual trigger that uses it.
 */
export async function GET(request: Request): Promise<Response> {
  if (!isAuthorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sent = await sendDueReminders();
  return Response.json({ sent });
}

export async function POST(request: Request): Promise<Response> {
  if (!isAuthorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sent = await sendDueReminders();
  return Response.json({ sent });
}
