import Razorpay from "razorpay";
import { NextResponse } from "next/server";
import { applyBookingTransition } from "@/lib/booking-state";
import { BookingOperationError, getBookingConfig } from "@/lib/booking-quote";
import { refundDeposit } from "@/lib/deposit";
import { getRazorpayTestCredentials } from "@/lib/razorpay-test";
import { bookingErrorResponse, reportBookingQueryFailure, unexpectedBookingError } from "@/app/api/bookings/_errors";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

const route = "api/bookings/[id]/cancel";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const client = await createServerClient();
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError) {
      console.error(`[${route}] auth.getUser failed`, authError);
      return bookingErrorResponse(route, "Could not verify your session.", 401, [authError]);
    }
    if (!auth.user) return NextResponse.json({ error: "Sign in to cancel this booking." }, { status: 401 });

    const { id } = await context.params;
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from("bookings")
      .select("id, borrower_id, lender_id, start_date, status, renter_fee_paise, rental_paise, payment_ref")
      .eq("id", id)
      .maybeSingle();
    if (bookingError) {
      const diagnostic = reportBookingQueryFailure(route, "bookings lookup", bookingError);
      return bookingErrorResponse(route, "Could not load this booking.", 500, [diagnostic]);
    }
    if (!booking || (booking.borrower_id !== auth.user.id && booking.lender_id !== auth.user.id)) {
      return bookingErrorResponse(route, "You cannot cancel this booking.", 404);
    }
    if (booking.status === "cancelled") return NextResponse.json({ success: true, alreadyCancelled: true });
    if (booking.status !== "requested" && booking.status !== "confirmed") {
      return bookingErrorResponse(route, "This booking can no longer be cancelled.", 409);
    }

    const config = await getBookingConfig();
    const hoursUntilStart = (Date.parse(`${booking.start_date}T00:00:00Z`) - Date.now()) / 3_600_000;
    const feeKeptPaise = hoursUntilStart < config.cancellationCutoffHours ? booking.renter_fee_paise : 0;
    const refundablePaymentPaise = booking.rental_paise + booking.renter_fee_paise - feeKeptPaise;
    const { data: paymentAudit, error: auditError } = await supabaseAdmin
      .from("audit_log")
      .select("payload")
      .eq("entity", "booking")
      .eq("entity_id", id)
      .eq("action", "payment_succeeded")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (auditError) {
      const diagnostic = reportBookingQueryFailure(route, "audit_log payment lookup", auditError);
      return bookingErrorResponse(route, "Could not load the payment reference.", 500, [diagnostic]);
    }

    await applyBookingTransition({
      bookingId: id,
      from: booking.status,
      to: "cancelled",
      actorId: auth.user.id,
      actorRole: auth.user.id === booking.borrower_id ? "borrower" : "lender",
      payload: { fee_kept_paise: feeKeptPaise },
    });

    const paymentId = paymentAudit?.payload && typeof paymentAudit.payload === "object"
      && !Array.isArray(paymentAudit.payload)
      ? paymentAudit.payload.payment_id
      : null;
    if (typeof paymentId === "string" && refundablePaymentPaise > 0) {
      const { keyId, keySecret } = getRazorpayTestCredentials();
      const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
      await razorpay.payments.refund(paymentId, {
        amount: refundablePaymentPaise,
        notes: { booking_id: id, reason: "booking_cancellation" },
      });
    }
    const depositRefundedPaise = await refundDeposit(id);
    return NextResponse.json({ success: true, feeKeptPaise, depositRefundedPaise });
  } catch (error) {
    if (error instanceof BookingOperationError) {
      return bookingErrorResponse(route, error.message, error.status, error.diagnostics);
    }
    return unexpectedBookingError(route, "Could not cancel this booking.", error);
  }
}
