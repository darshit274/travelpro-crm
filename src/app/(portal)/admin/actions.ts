"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/auth/roles";
import { createUserWithRole } from "@/lib/auth/admin";
import { prisma } from "@/lib/prisma";
import { isLiveTripStatus } from "@/lib/admin/live-trip-status";
import { formatCurrency } from "@/lib/format";
import { recordAudit } from "@/lib/audit/log";
import { sendEmail } from "@/lib/email/send";

/**
 * The only trip-status values that exist anywhere in this codebase (see
 * `prisma/seed.ts`'s `tripStatus: "Upcoming" | "Boarding Soon" | "In
 * Progress"` type and `trips/page.tsx`'s `TRIP_STATUS_FILTERS`). Every
 * live-trip protection in the app (the delete-block, the Overview "live
 * trips" count, the Trips page status filter, status badge colors) matches
 * these exact literal strings, so `updateBooking` validates against them
 * too — a typo'd/mis-cased value would silently exempt a live trip from
 * every one of those protections.
 */
const VALID_TRIP_STATUSES = ["Upcoming", "Boarding Soon", "In Progress"] as const;

export interface CreateBookingInput {
  customerEmail: string;
  customerName: string; // only used if a new customer account must be invited
  destination: string;
  packageName: string;
  startDate: string; // ISO date string
  endDate: string; // ISO date string
  guests: string;
  totalPrice: number;
  managerId: string;
}

export interface BookingEditValues {
  destination: string;
  packageName: string;
  startDate: string; // ISO
  endDate: string; // ISO
  guests: string;
  totalPrice: number;
  paymentStatus: string;
  tripStatus: string;
  managerId: string;
}

export interface UpdateBookingInput {
  destination: string;
  packageName: string;
  startDate: string; // ISO
  endDate: string; // ISO
  guests: string;
  totalPrice: number;
  paymentStatus: string;
  tripStatus: string;
  managerId: string;
}

export interface BookingDetail {
  id: string;
  bookingCode: string;
  customer: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    accountStatus: "invited" | "active";
    avatarUrl: string | null;
  };
  manager: { id: string; name: string; avatarUrl: string | null } | null;
  destination: string;
  packageName: string;
  startDate: string; // ISO
  endDate: string; // ISO
  guests: string;
  totalPrice: string; // formatted, e.g. "$7,987.00"
  paymentStatus: string;
  tripStatus: string;
  itinerary: Array<{
    id: string;
    dayNumber: number;
    title: string;
    location: string;
    dateTime: string;
    state: "done" | "active" | "upcoming";
  }>;
  payments: Array<{ id: string; amount: string; paidAt: string | null }>;
}

/**
 * Resolves the signed-in caller for this request, but only if their role is
 * admin. Every action in this file calls this first and bails out before
 * touching the database otherwise. The returned id/email (not a Prisma
 * lookup — already on the auth session) are what mutating actions pass to
 * `recordAudit`.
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

/**
 * Looks up a user by id and returns it only if they're a staff member —
 * the only accounts valid as a booking's manager. Returns `null` both when
 * the id doesn't exist and when it belongs to a non-staff account, since
 * callers treat both cases identically ("that manager doesn't exist").
 */
async function findStaffManager(
  managerId: string
): Promise<{ id: string; name: string; email: string } | null> {
  const manager = await prisma.user.findUnique({ where: { id: managerId } });
  return manager && manager.role === "staff" ? manager : null;
}

export async function createBooking(
  input: CreateBookingInput
): Promise<{ error: string } | { bookingId: string }> {
  const caller = await getAdminCaller();
  if (!caller) {
    return { error: "Forbidden" };
  }

  // Validate the manager before resolving/inviting the customer, so an
  // invalid managerId never triggers a real invite email as a side effect.
  if (!(await findStaffManager(input.managerId))) {
    return { error: "That manager doesn't exist." };
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: input.customerEmail },
  });

  let customerId: string;

  if (existingUser) {
    if (existingUser.role !== "customer") {
      return {
        error:
          "That email belongs to a staff or admin account, not a customer.",
      };
    }
    customerId = existingUser.id;
  } else {
    // No account with this email yet — route them through the real invite
    // flow (no `password`, so Supabase sends an invite/set-password email).
    // This can throw (e.g. Supabase's SMTP hourly send limit), so it's
    // wrapped rather than left to propagate as an unhandled rejection,
    // which would otherwise leave the New Booking modal stuck on
    // "Creating…" forever with no error message.
    try {
      const invited = await createUserWithRole({
        email: input.customerEmail,
        name: input.customerName,
        role: "customer",
      });
      customerId = invited.id;
    } catch {
      return {
        error:
          "Something went wrong inviting this customer. Try again.",
      };
    }
  }

  // A random 5-digit bookingCode could in principle collide with an
  // existing one (bookingCode is unique) — no retry logic here, just make
  // sure the failure surfaces as an `{error}` instead of an unhandled
  // exception.
  const bookingCode = "TP-" + Math.floor(10000 + Math.random() * 90000);

  try {
    const created = await prisma.booking.create({
      data: {
        bookingCode,
        customerId,
        managerId: input.managerId,
        destination: input.destination,
        packageName: input.packageName,
        startDate: new Date(input.startDate),
        endDate: new Date(input.endDate),
        guests: input.guests,
        totalPrice: input.totalPrice,
        tripStatus: "Upcoming",
        paymentStatus: "Pending",
      },
    });

    await recordAudit({
      actorId: caller.id,
      actorName: caller.email,
      action: "booking.create",
      entityType: "booking",
      entityId: created.id,
      summary: `Created booking ${bookingCode} to ${input.destination}`,
    });

    try {
      await sendEmail({
        to: input.customerEmail,
        subject: `Your trip to ${input.destination} is booked!`,
        html: `<p>Hi ${input.customerName},</p><p>Your trip to ${input.destination} (${input.packageName}) is confirmed. Booking code: ${bookingCode}.</p>`,
      });
    } catch {
      // A failed confirmation email never turns a successful booking
      // into an error response — same posture as createUserWithRole's
      // own try/catch above.
    }

    return { bookingId: created.id };
  } catch {
    return {
      error: "Something went wrong creating the booking. Try again.",
    };
  }
}

/**
 * Resolves the signed-in caller for `reassignBookingManager`: an admin, or
 * a staff member whose own `staffRank` is `"senior"`. Scoped to this one
 * action rather than folded into `getAdminCaller`, since every other
 * action in this file stays admin-only.
 */
async function getReassignCaller(): Promise<{ id: string; email: string } | null> {
  const supabase = await createServerSupabaseClient();
  const role = await getSessionRole(supabase);
  if (role !== "admin" && role !== "staff") {
    return null;
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }
  if (role === "staff") {
    const caller = await prisma.user.findUnique({ where: { id: user.id } });
    if (caller?.staffRank !== "senior") {
      return null;
    }
  }
  return { id: user.id, email: user.email ?? "unknown" };
}

export async function reassignBookingManager(
  bookingId: string,
  managerId: string
): Promise<{ error: string } | { success: true }> {
  const caller = await getReassignCaller();
  if (!caller) {
    return { error: "Forbidden" };
  }

  const manager = await findStaffManager(managerId);
  if (!manager) {
    return { error: "That manager doesn't exist." };
  }

  await prisma.booking.update({
    where: { id: bookingId },
    data: { managerId },
  });

  await recordAudit({
    actorId: caller.id,
    actorName: caller.email,
    action: "booking.reassign_manager",
    entityType: "booking",
    entityId: bookingId,
    summary: `Reassigned booking to ${manager.name}`,
  });

  try {
    await sendEmail({
      to: manager.email,
      subject: "You've been assigned a new trip to manage",
      html: `<p>Hi ${manager.name},</p><p>You've been assigned as the trip manager for booking ${bookingId}.</p>`,
    });
  } catch {
    // A failed notification email never turns a successful reassignment
    // into an error response.
  }

  return { success: true };
}

export async function getBookingDetail(
  bookingId: string
): Promise<BookingDetail | { error: string }> {
  if (!(await getAdminCaller())) {
    return { error: "Forbidden" };
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      customer: true,
      manager: true,
      itineraryItems: { orderBy: { dayNumber: "asc" } },
      payments: { orderBy: { paidAt: "desc" } },
    },
  });

  if (!booking) {
    return { error: "Booking not found." };
  }

  return {
    id: booking.id,
    bookingCode: booking.bookingCode,
    customer: {
      id: booking.customer.id,
      name: booking.customer.name,
      email: booking.customer.email,
      phone: booking.customer.phone,
      accountStatus: booking.customer.accountStatus,
      avatarUrl: booking.customer.avatarUrl,
    },
    manager: booking.manager
      ? {
          id: booking.manager.id,
          name: booking.manager.name,
          avatarUrl: booking.manager.avatarUrl,
        }
      : null,
    destination: booking.destination,
    packageName: booking.packageName,
    startDate: new Date(booking.startDate).toISOString(),
    endDate: new Date(booking.endDate).toISOString(),
    guests: booking.guests,
    totalPrice: formatCurrency(booking.totalPrice),
    paymentStatus: booking.paymentStatus,
    tripStatus: booking.tripStatus,
    itinerary: booking.itineraryItems.map((item) => ({
      id: item.id,
      dayNumber: item.dayNumber,
      title: item.title,
      location: item.location,
      dateTime: new Date(item.dateTime).toISOString(),
      state: item.state,
    })),
    payments: booking.payments.map((payment) => ({
      id: payment.id,
      amount: formatCurrency(payment.amount),
      paidAt: payment.paidAt ? new Date(payment.paidAt).toISOString() : null,
    })),
  };
}

export async function getBookingEditValues(
  bookingId: string
): Promise<BookingEditValues | { error: string }> {
  if (!(await getAdminCaller())) {
    return { error: "Forbidden" };
  }

  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });

  if (!booking) {
    return { error: "Booking not found." };
  }

  return {
    destination: booking.destination,
    packageName: booking.packageName,
    startDate: new Date(booking.startDate).toISOString(),
    endDate: new Date(booking.endDate).toISOString(),
    guests: booking.guests,
    totalPrice: Number(booking.totalPrice),
    paymentStatus: booking.paymentStatus,
    tripStatus: booking.tripStatus,
    managerId: booking.managerId ?? "",
  };
}

export async function updateBooking(
  bookingId: string,
  input: UpdateBookingInput
): Promise<{ error: string } | { success: true }> {
  const caller = await getAdminCaller();
  if (!caller) {
    return { error: "Forbidden" };
  }

  const manager = await findStaffManager(input.managerId);
  if (!manager) {
    return { error: "That manager doesn't exist." };
  }

  if (!(VALID_TRIP_STATUSES as readonly string[]).includes(input.tripStatus)) {
    return { error: "Invalid trip status." };
  }

  const before = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { managerId: true },
  });

  try {
    // Listed explicitly (not `...input`) so an extra key a caller sends
    // (e.g. `customerId`, `bookingCode`, `id`) never gets written through —
    // server actions are effectively public POST endpoints, so the
    // `UpdateBookingInput` TypeScript type alone doesn't protect against
    // that at runtime. Matches `createBooking`'s own explicit field list
    // above.
    await prisma.booking.update({
      where: { id: bookingId },
      data: {
        destination: input.destination,
        packageName: input.packageName,
        startDate: new Date(input.startDate),
        endDate: new Date(input.endDate),
        guests: input.guests,
        totalPrice: input.totalPrice,
        paymentStatus: input.paymentStatus,
        tripStatus: input.tripStatus,
        managerId: input.managerId,
      },
    });

    await recordAudit({
      actorId: caller.id,
      actorName: caller.email,
      action: "booking.update",
      entityType: "booking",
      entityId: bookingId,
      summary: `Updated booking: trip status ${input.tripStatus}, payment status ${input.paymentStatus}`,
    });

    if (before?.managerId !== input.managerId) {
      try {
        await sendEmail({
          to: manager.email,
          subject: "You've been assigned a new trip to manage",
          html: `<p>Hi ${manager.name},</p><p>You've been assigned as the trip manager for booking ${bookingId}.</p>`,
        });
      } catch {
        // A failed notification email never turns a successful update
        // into an error response.
      }
    }

    return { success: true };
  } catch {
    return {
      error: "Something went wrong updating the booking. Try again.",
    };
  }
}

export async function deleteBooking(
  bookingId: string
): Promise<{ error: string } | { success: true }> {
  const caller = await getAdminCaller();
  if (!caller) {
    return { error: "Forbidden" };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        select: { tripStatus: true },
      });

      if (!booking) {
        throw new Error("NOT_FOUND");
      }

      if (isLiveTripStatus(booking.tripStatus)) {
        throw new Error("LIVE_TRIP");
      }

      await tx.booking.update({
        where: { id: bookingId },
        data: { deletedAt: new Date() },
      });
    });

    await recordAudit({
      actorId: caller.id,
      actorName: caller.email,
      action: "booking.delete",
      entityType: "booking",
      entityId: bookingId,
      summary: `Deleted booking ${bookingId}`,
    });

    return { success: true };
  } catch (err) {
    if (err instanceof Error && err.message === "LIVE_TRIP") {
      return {
        error: "This trip is currently in progress and can't be deleted.",
      };
    }
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return { error: "Booking not found." };
    }
    return {
      error: "Something went wrong deleting this trip. Try again.",
    };
  }
}
