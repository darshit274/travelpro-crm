"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/auth/roles";
import { banUserAccount, unbanUserAccount, updateUserEmail } from "@/lib/auth/admin";
import { prisma, prismaWithDeleted } from "@/lib/prisma";
import { LIVE_TRIP_STATUSES } from "@/lib/admin/live-trip-status";
import { formatDateRange } from "@/lib/admin/booking-rows";
import { recordAudit } from "@/lib/audit/log";

export interface UserEditValues {
  id: string;
  role: "staff" | "customer";
  name: string;
  email: string;
  phone: string | null;
  region: string | null;
  status: string | null;
  capacity: number | null;
  staffRank: "junior" | "senior" | null;
}

export interface UpdateUserInput {
  name: string;
  email: string;
  phone: string | null;
  region?: string | null;
  status?: string | null;
  capacity?: number | null;
  staffRank?: "junior" | "senior";
}

export interface CustomerProfile {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  accountStatus: "invited" | "active";
  bookings: Array<{
    id: string;
    bookingCode: string;
    destination: string;
    dates: string;
    tripStatus: string;
  }>;
}

/**
 * Resolves the signed-in caller for this request, but only if their role is
 * admin. Every action in this file calls this first and bails out before
 * touching the database otherwise. A second, small, private copy of the
 * same check in `actions.ts` — kept per that file's existing precedent of
 * each action file owning this check rather than importing across the two.
 */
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

export async function getUserEditValues(
  userId: string
): Promise<UserEditValues | { error: string }> {
  if (!(await getAdminCaller())) {
    return { error: "Forbidden" };
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user || (user.role !== "staff" && user.role !== "customer")) {
    return { error: "Account not found." };
  }

  return {
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    phone: user.phone,
    region: user.region,
    status: user.status,
    capacity: user.capacity,
    staffRank: user.role === "staff" ? user.staffRank : null,
  };
}

export async function updateUser(
  userId: string,
  input: UpdateUserInput
): Promise<{ error: string } | { success: true }> {
  const caller = await getAdminCaller();
  if (!caller) {
    return { error: "Forbidden" };
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user || (user.role !== "staff" && user.role !== "customer")) {
    return { error: "Account not found." };
  }

  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone,
        ...(user.role === "staff"
          ? {
              region: input.region,
              status: input.status,
              capacity: input.capacity,
              staffRank: input.staffRank,
            }
          : {}),
      },
    });
  } catch {
    return {
      error: "Something went wrong updating this account. Try again.",
    };
  }

  if (input.email !== user.email) {
    try {
      await updateUserEmail(userId, input.email);
    } catch {
      // Revert the Prisma email change so Prisma and Supabase Auth don't
      // disagree about this user's email after a failed Auth update.
      await prisma.user.update({
        where: { id: userId },
        data: { email: user.email },
      });

      return {
        error:
          "Something went wrong updating this account's email. Try again.",
      };
    }
  }

  await recordAudit({
    actorId: caller.id,
    actorName: caller.email,
    action: "user.update",
    entityType: "user",
    entityId: userId,
    summary: `Updated account ${input.name} (${input.email})`,
  });

  return { success: true };
}

export async function deleteUser(
  userId: string
): Promise<{ error: string } | { success: true }> {
  const caller = await getAdminCaller();
  if (!caller) {
    return { error: "Forbidden" };
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user || (user.role !== "staff" && user.role !== "customer")) {
    return { error: "Account not found." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      if (user.role === "customer") {
        const liveBooking = await tx.booking.findFirst({
          where: {
            customerId: userId,
            tripStatus: { in: [...LIVE_TRIP_STATUSES] },
          },
        });

        if (liveBooking) {
          throw new Error("LIVE_TRIP");
        }
      } else {
        // Beyond `managerId`, `Checkpoint.staffId`, `Document.uploadedBy`,
        // and `Message.senderId`/`receiverId` all cascade-delete when this
        // `User` is deleted, so a staff member tied to a live trip through
        // any of those (not just as its current manager — e.g. they
        // managed it, got reassigned, and are now being deleted) must also
        // block the delete, or their checkpoints/documents/messages on that
        // still-live trip would silently vanish.
        const liveBooking = await tx.booking.findFirst({
          where: {
            tripStatus: { in: [...LIVE_TRIP_STATUSES] },
            OR: [
              { managerId: userId },
              { checkpoints: { some: { staffId: userId } } },
              { documents: { some: { uploadedBy: userId } } },
              {
                messages: {
                  some: { OR: [{ senderId: userId }, { receiverId: userId }] },
                },
              },
            ],
          },
        });

        if (liveBooking) {
          throw new Error("LIVE_TRIP");
        }

        // `Booking.manager` never cascades, so other bookings this staff
        // member manages must be explicitly unassigned before the `User`
        // row is deleted, or deleting them would fail/cascade-delete those
        // bookings instead.
        await tx.booking.updateMany({
          where: { managerId: userId },
          data: { managerId: null },
        });
      }
    });
  } catch (err) {
    if (err instanceof Error && err.message === "LIVE_TRIP") {
      return {
        error:
          "This account manages or is booked on a trip currently in progress and can't be deleted.",
      };
    }
    return {
      error: "Something went wrong deleting this account. Try again.",
    };
  }

  // Supabase Auth can't share a Postgres transaction with Prisma, so the
  // ban and the soft-delete happen in sequence outside of it. The Auth
  // account is banned first: if that fails, the Prisma row is untouched
  // and nothing is lost; if the later `deletedAt` write fails, login is
  // already blocked but the row still shows as active (the safer side to
  // fail on, not the reverse).
  try {
    await banUserAccount(userId);
  } catch {
    return {
      error: "Something went wrong deleting this account's login. Try again.",
    };
  }

  try {
    await prismaWithDeleted.user.update({
      where: { id: userId },
      data: { deletedAt: new Date() },
    });
  } catch {
    return {
      error:
        "This account's login was removed, but something went wrong deleting its data. Try again.",
    };
  }

  await recordAudit({
    actorId: caller.id,
    actorName: caller.email,
    action: "user.delete",
    entityType: "user",
    entityId: userId,
    summary: `Deleted ${user.role} account ${user.name} (${user.email})`,
  });

  return { success: true };
}

export async function getCustomerProfile(
  customerId: string
): Promise<CustomerProfile | { error: string }> {
  if (!(await getAdminCaller())) {
    return { error: "Forbidden" };
  }

  const customer = await prisma.user.findUnique({
    where: { id: customerId },
    include: { bookingsAsCustomer: { where: { deletedAt: null }, orderBy: { createdAt: "desc" } } },
  });

  if (!customer || customer.role === "staff" || customer.role === "admin") {
    return { error: "Customer not found." };
  }

  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    avatarUrl: customer.avatarUrl,
    accountStatus: customer.accountStatus,
    bookings: customer.bookingsAsCustomer.map((booking) => ({
      id: booking.id,
      bookingCode: booking.bookingCode,
      destination: booking.destination,
      dates: formatDateRange(booking.startDate, booking.endDate),
      tripStatus: booking.tripStatus,
    })),
  };
}

/**
 * Restores a soft-deleted user: un-bans the Supabase Auth account and
 * clears `deletedAt`. The exact inverse of `deleteUser`'s final two steps.
 */
export async function restoreUser(
  userId: string
): Promise<{ error: string } | { success: true }> {
  const caller = await getAdminCaller();
  if (!caller) {
    return { error: "Forbidden" };
  }

  await unbanUserAccount(userId);
  await prismaWithDeleted.user.update({
    where: { id: userId },
    data: { deletedAt: null },
  });

  await recordAudit({
    actorId: caller.id,
    actorName: caller.email,
    action: "user.restore",
    entityType: "user",
    entityId: userId,
    summary: `Restored account ${userId}`,
  });

  return { success: true };
}

/**
 * Restores a soft-deleted booking by clearing `deletedAt`. The exact
 * inverse of `deleteBooking`'s soft-delete in `actions.ts`.
 */
export async function restoreBooking(
  bookingId: string
): Promise<{ error: string } | { success: true }> {
  const caller = await getAdminCaller();
  if (!caller) {
    return { error: "Forbidden" };
  }

  await prismaWithDeleted.booking.update({
    where: { id: bookingId },
    data: { deletedAt: null },
  });

  await recordAudit({
    actorId: caller.id,
    actorName: caller.email,
    action: "booking.restore",
    entityType: "booking",
    entityId: bookingId,
    summary: `Restored booking ${bookingId}`,
  });

  return { success: true };
}
