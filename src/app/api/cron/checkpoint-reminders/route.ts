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
 * Cron endpoint (invoked by an external scheduler, e.g. Vercel Cron) that
 * emails every customer with a checkpoint due in the next 24 hours that
 * hasn't already been completed or reminded about, then marks it so a
 * later run never double-sends.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isAuthorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const checkpoints = await prisma.checkpoint.findMany({
    where: {
      isCompleted: false,
      reminderSentAt: null,
      scheduledTime: { gte: now, lte: new Date(now.getTime() + 24 * 60 * 60 * 1000) },
    },
    include: { booking: { include: { customer: true } } },
  });

  for (const checkpoint of checkpoints) {
    try {
      await sendEmail({
        to: checkpoint.booking.customer.email,
        subject: "Upcoming checkpoint reminder",
        html: `<p>Reminder: ${checkpoint.taskDescription}</p>`,
      });
    } catch {
      // A failed reminder email never blocks the others, or leaves
      // reminderSentAt unset so it just retries next run.
      continue;
    }

    await prisma.checkpoint.update({
      where: { id: checkpoint.id },
      data: { reminderSentAt: new Date() },
    });
  }

  return Response.json({ sent: checkpoints.length });
}
