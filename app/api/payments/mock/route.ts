import { NextResponse } from "next/server";
import {
  bookingErrorResponse,
  reportBookingQueryFailure,
  unexpectedBookingError,
} from "@/app/api/bookings/_errors";
import { BookingOperationError } from "@/lib/booking-quote";
import { finalizeSuccessfulPayment } from "@/lib/payment-finalize";
import { getPaymentMode } from "@/lib/payment-mode";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

const route = "api/payments/mock";

type MockOutcome = "success" | "failure";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function hasOverlapConstraint(error: unknown): boolean {
  if (!isRecord(error)) return false;
  if (error.code === "23P01") return true;
  if (typeof error.message === "string"
    && (error.message.includes("bookings_item_id_daterange_excl") || error.message.toLowerCase().includes("exclusion constraint"))) {
    return true;
  }
  if (Array.isArray(error.diagnostics)) {
    return error.diagnostics.some((diagnostic) => hasOverlapConstraint(diagnostic));
  }
  if (isRecord(error.error) && hasOverlapConstraint(error.error)) return true;
  return false;
}

export async function POST(request: Request) {
  let paymentMode: "mock" | "razorpay";
  try {
    paymentMode = getPaymentMode();
  } catch (error) {
    return unexpectedBookingError(route, "Could not determine payment mode.", error);
  }
  if (paymentMode !== "mock") {
    return NextResponse.json({ error: "Mock payments are disabled." }, { status: 404 });
  }

  try {
    const client = await createServerClient();
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError) {
      const diagnostic = reportBookingQueryFailure(route, "auth.getUser", authError);
      return bookingErrorResponse(route, "Could not verify your session.", 401, [diagnostic]);
    }
    if (!auth.user) return NextResponse.json({ error: "Sign in to complete this demo payment." }, { status: 401 });

    let body: unknown;
    try {
      body = await request.json();
    } catch (error) {
      return bookingErrorResponse(route, "Request body must be valid JSON.", 400, [{ message: String(error) }]);
    }
    if (!isRecord(body) || typeof body.bookingId !== "string"
      || (body.outcome !== "success" && body.outcome !== "failure")) {
      return bookingErrorResponse(route, 'Send a bookingId and outcome ("success" or "failure").', 400);
    }
    const outcome: MockOutcome = body.outcome;

    const { data: booking, error: bookingError } = await supabaseAdmin
      .from("bookings")
      .select("id, item_id, borrower_id, start_date, end_date, days, rental_paise, renter_fee_paise, deposit_paise, status, payment_ref, deposit_ref")
      .eq("id", body.bookingId)
      .maybeSingle();
    if (bookingError) {
      const diagnostic = reportBookingQueryFailure(route, "bookings lookup", bookingError);
      return bookingErrorResponse(route, "Could not load this booking.", 500, [diagnostic]);
    }
    if (!booking || booking.borrower_id !== auth.user.id) {
      return bookingErrorResponse(route, "This booking does not belong to you.", 403);
    }
    if (booking.status !== "requested") {
      return bookingErrorResponse(route, "Only requested bookings can be paid.", 409);
    }
    if (!booking.payment_ref?.startsWith("mock_order_")) {
      return bookingErrorResponse(route, "This booking was not created in mock payment mode.", 409);
    }

    const { data: paidAudit, error: paidAuditError } = await supabaseAdmin
      .from("audit_log")
      .select("id")
      .eq("entity", "booking")
      .eq("entity_id", booking.id)
      .eq("action", "payment_succeeded")
      .limit(1)
      .maybeSingle();
    if (paidAuditError) {
      const diagnostic = reportBookingQueryFailure(route, "audit_log payment status lookup", paidAuditError);
      return bookingErrorResponse(route, "Could not verify whether this booking was paid.", 500, [diagnostic]);
    }
    if (paidAudit || booking.deposit_ref) {
      return bookingErrorResponse(route, "This booking has already been paid.", 409);
    }

    const amountPaise = booking.rental_paise + booking.renter_fee_paise;
    if (!Number.isSafeInteger(amountPaise) || amountPaise < 0
      || !Number.isSafeInteger(booking.days) || booking.days < 1) {
      return bookingErrorResponse(route, "The server could not recalculate this booking amount.", 500);
    }

    if (outcome === "failure") {
      const { error: auditError } = await supabaseAdmin.from("audit_log").insert({
        actor_id: auth.user.id,
        entity: "booking",
        entity_id: booking.id,
        action: "mock_payment_failed",
        payload: {
          order_id: booking.payment_ref,
          amount_paise: amountPaise,
          outcome: "failure",
        },
      });
      if (auditError) {
        const diagnostic = reportBookingQueryFailure(route, "audit_log mock payment failure insert", auditError);
        return bookingErrorResponse(route, "Could not record the demo payment failure.", 500, [diagnostic]);
      }
      return NextResponse.json({
        success: false,
        message: "Demo payment failed. Your booking remains requested.",
        bookingId: booking.id,
        amountPaise,
      });
    }

    const result = await finalizeSuccessfulPayment(
      booking.payment_ref,
      `mock_payment_${booking.id}`,
      auth.user.id,
    );
    return NextResponse.json({
      success: true,
      message: "Demo payment succeeded.",
      amountPaise,
      ...result,
    });
  } catch (error) {
    if (hasOverlapConstraint(error)) {
      const diagnostic = error instanceof BookingOperationError ? error.diagnostics : [error];
      return bookingErrorResponse(route, "These dates are no longer available.", 409, diagnostic);
    }
    if (error instanceof BookingOperationError) {
      return bookingErrorResponse(route, error.message, error.status, error.diagnostics);
    }
    return unexpectedBookingError(route, "Could not process the demo payment.", error);
  }
}
