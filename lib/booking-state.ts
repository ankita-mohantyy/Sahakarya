import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { BookingStatus } from "@/lib/types";
import { reportBookingQueryFailure } from "@/app/api/bookings/_errors";
import { BookingOperationError } from "@/lib/booking-quote";

export type BookingActorRole = "borrower" | "lender" | "admin" | "system";

const transitions: Record<BookingStatus, Partial<Record<BookingStatus, BookingActorRole[]>>> = {
  requested: {
    confirmed: ["lender", "admin", "system"],
    cancelled: ["borrower", "lender", "admin", "system"],
    disputed: ["borrower", "lender", "admin", "system"],
  },
  confirmed: {
    handed_over: ["lender", "admin"],
    cancelled: ["borrower", "lender", "admin", "system"],
    disputed: ["borrower", "lender", "admin", "system"],
  },
  handed_over: {
    returned: ["borrower", "lender", "admin"],
    disputed: ["borrower", "lender", "admin", "system"],
  },
  returned: {
    completed: ["admin", "system"],
    disputed: ["borrower", "lender", "admin", "system"],
  },
  completed: {},
  cancelled: {},
  disputed: {
    completed: ["admin"],
    cancelled: ["admin"],
  },
};

export function canTransition(from: BookingStatus, to: BookingStatus, actorRole: BookingActorRole): boolean {
  return transitions[from][to]?.includes(actorRole) ?? false;
}

export async function applyBookingTransition(input: {
  bookingId: string;
  from: BookingStatus;
  to: BookingStatus;
  actorId: string | null;
  actorRole: BookingActorRole;
  payload?: Record<string, unknown>;
}): Promise<void> {
  const { bookingId, from, to, actorId, actorRole } = input;
  if (!canTransition(from, to, actorRole)) {
    throw new Error(`Booking transition ${from} -> ${to} is not allowed for ${actorRole}`);
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from("bookings")
    .update({ status: to })
    .eq("id", bookingId)
    .eq("status", from)
    .select("id")
    .maybeSingle();
  if (updateError) {
    const diagnostic = reportBookingQueryFailure("lib/booking-state", "bookings status update", updateError);
    throw new BookingOperationError("Could not update the booking status.", 500, [diagnostic]);
  }
  if (!updated) throw new Error("The booking status changed before this update could be applied.");

  const { error: auditError } = await supabaseAdmin.from("audit_log").insert({
    actor_id: actorId,
    entity: "booking",
    entity_id: bookingId,
    action: "status_changed",
    payload: { from, to, actorRole, ...(input.payload ?? {}) },
  });
  if (auditError) {
    const diagnostic = reportBookingQueryFailure("lib/booking-state", "audit_log insert", auditError);
    throw new BookingOperationError("The booking changed, but its audit record could not be saved.", 500, [diagnostic]);
  }
}
