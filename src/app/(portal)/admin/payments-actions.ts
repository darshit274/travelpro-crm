"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";
import { chargeMock } from "@/lib/payments/mock-gateway";
import { recordAudit } from "@/lib/audit/log";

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

/**
 * Records a payment against a booking via the mock gateway, then
 * recomputes the booking's `paymentStatus` from the running total of
 * every `"succeeded"` payment against it — not just this one — so partial
 * payments made across several calls still land on the right status.
 */
export async function recordPayment(
  bookingId: string,
  amount: number
): Promise<{ error: string } | { success: true }> {
  const caller = await getAdminCaller();
  if (!caller) {
    return { error: "Forbidden" };
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "Enter a payment amount greater than $0." };
  }

  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) {
    return { error: "Booking not found." };
  }

  const charge = await chargeMock({ amount });

  await prisma.payment.create({
    data: {
      bookingId,
      amount,
      status: "succeeded",
      gatewayTxnId: charge.gatewayTxnId,
      paidAt: new Date(),
    },
  });

  const aggregate = await prisma.payment.aggregate({
    where: { bookingId, status: "succeeded" },
    _sum: { amount: true },
  });
  const totalPaid = Number(aggregate._sum.amount ?? 0);
  const totalPrice = Number(booking.totalPrice);
  const paymentStatus =
    totalPaid <= 0 ? "Pending" : totalPaid < totalPrice ? "Partially Paid" : "Paid in Full";

  await prisma.booking.update({
    where: { id: bookingId },
    data: { paymentStatus },
  });

  await recordAudit({
    actorId: caller.id,
    actorName: caller.email,
    action: "payment.record",
    entityType: "booking",
    entityId: bookingId,
    summary: `Recorded a $${amount} payment`,
  });

  return { success: true };
}
