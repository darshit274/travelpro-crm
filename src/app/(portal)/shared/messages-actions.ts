"use server";

import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth/session";

export interface ThreadMessage {
  id: string;
  senderId: string;
  text: string;
  createdAt: string;
}

/**
 * Resolves the caller's id and the booking's customer/manager pair, then
 * confirms the caller is one of those two. Shared by all three actions
 * below, since none of them has a broader caller than "this booking's
 * customer or its manager" — not even admin, which has no stake in a
 * specific booking's message thread.
 */
async function getThreadParticipant(
  bookingId: string
): Promise<{ callerId: string; customerId: string; managerId: string | null } | null> {
  const callerId = await getSessionUserId();
  if (!callerId) return null;

  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) return null;

  if (callerId !== booking.customerId && callerId !== booking.managerId) {
    return null;
  }

  return { callerId, customerId: booking.customerId, managerId: booking.managerId };
}

export async function sendMessage(
  bookingId: string,
  text: string
): Promise<{ error: string } | { success: true }> {
  const participant = await getThreadParticipant(bookingId);
  if (!participant) {
    return { error: "Forbidden" };
  }

  const receiverId =
    participant.callerId === participant.customerId
      ? participant.managerId
      : participant.customerId;

  // A booking with no manager yet has no one on the other end of this
  // thread — distinct from "Forbidden" (the caller IS a participant),
  // so it gets its own message.
  if (!receiverId) {
    return { error: "This booking has no manager assigned yet." };
  }

  await prisma.message.create({
    data: {
      bookingId,
      senderId: participant.callerId,
      receiverId,
      messageText: text,
    },
  });

  return { success: true };
}

export async function markThreadRead(
  bookingId: string
): Promise<{ error: string } | void> {
  const participant = await getThreadParticipant(bookingId);
  if (!participant) {
    return { error: "Forbidden" };
  }

  await prisma.message.updateMany({
    where: { bookingId, receiverId: participant.callerId, isRead: false },
    data: { isRead: true },
  });
}

export async function getThreadMessages(
  bookingId: string
): Promise<ThreadMessage[] | { error: string }> {
  const participant = await getThreadParticipant(bookingId);
  if (!participant) {
    return { error: "Forbidden" };
  }

  const messages = await prisma.message.findMany({
    where: { bookingId },
    orderBy: { createdAt: "asc" },
  });

  return messages.map((message) => ({
    id: message.id,
    senderId: message.senderId,
    text: message.messageText,
    createdAt: message.createdAt.toISOString(),
  }));
}
