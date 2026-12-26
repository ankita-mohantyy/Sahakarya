import Razorpay from "razorpay";
import { NextResponse } from "next/server";
import { bookingErrorResponse, reportBookingQueryFailure, unexpectedBookingError } from "@/app/api/bookings/_errors";
import { BookingOperationError } from "@/lib/booking-quote";
import { refundDeposit } from "@/lib/deposit";
import { applyBookingTransition } from "@/lib/booking-state";
import { getRazorpayTestCredentials } from "@/lib/razorpay-test";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

const route = "api/bookings/[id]/decision";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const client = await createServerClient();
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError) {
      console.error(`[${route}] auth.getUser failed`, authError);
      return bookingErrorResponse(route, "Could not verify your session.", 401, [authError]);
    }
    if (!auth.user) return NextResponse.json({ error: "Sign in to manage this booking." }, { status: 401 });

    let body: unknown;
    try {
      body = await request.json();
    } catch (error) {
      return bookingErrorResponse(route, "Request body must be valid JSON.", 400, [{ message: String(error) }]);
    }
    if (!body || typeof body !== "object" || !["accept", "decline"].includes(String((body as Record<string, unknown>).decision))) {
      return bookingErrorResponse(route, "Choose accept or decline.", 400);
    }
    const decision = (body as { decision: "accept" | "decline" }).decision;
    const { id } = await context.params;
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from("bookings")
      .select("id, item_id, lender_id, borrower_id, start_date, end_date, status, rental_paise, renter_fee_paise")
      .eq("id", id)
      .maybeSingle();
    if (bookingError) {
      const diagnostic = reportBookingQueryFailure(route, "bookings lookup", bookingError);
      return bookingErrorResponse(route, "Could not load this booking.", 500, [diagnostic]);
    }
    if (!booking || booking.lender_id !== auth.user.id) return bookingErrorResponse(route, "You cannot decide this booking.", 404);
    if (booking.status !== "requested") return bookingErrorResponse(route, "This booking is no longer awaiting a decision.", 409);

    if (decision === "accept") {
      await applyBookingTransition({
        bookingId: id,
        from: "requested",
        to: "confirmed",
        actorId: auth.user.id,
        actorRole: "lender",
      });
      return NextResponse.json({ success: true, status: "confirmed" });
    }

    const { data: paymentAudit, error: auditError } = await supabaseAdmin
      .from("audit_log").select("payload").eq("entity", "booking").eq("entity_id", id)
      .eq("action", "payment_succeeded").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (auditError) {
      const diagnostic = reportBookingQueryFailure(route, "audit_log payment lookup", auditError);
      return bookingErrorResponse(route, "Could not load the payment reference.", 500, [diagnostic]);
    }
    const paymentId = paymentAudit?.payload && typeof paymentAudit.payload === "object" && !Array.isArray(paymentAudit.payload)
      ? paymentAudit.payload.payment_id
      : null;

    await applyBookingTransition({
      bookingId: id,
      from: "requested",
      to: "cancelled",
      actorId: auth.user.id,
      actorRole: "lender",
      payload: { reason: "lender_declined", refund_amount_paise: booking.rental_paise + booking.renter_fee_paise },
    });

    if (typeof paymentId === "string") {
      const { keyId, keySecret } = getRazorpayTestCredentials();
      const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
      await razorpay.payments.refund(paymentId, {
        amount: booking.rental_paise + booking.renter_fee_paise,
        notes: { booking_id: id, reason: "lender_declined" },
      });
    }
    const depositRefundedPaise = await refundDeposit(id);
    const { error: blockDeleteError } = await supabaseAdmin.from("availability_blocks").delete()
      .eq("item_id", booking.item_id)
      .eq("start_date", booking.start_date)
      .eq("end_date", booking.end_date)
      .eq("reason", "booked");
    if (blockDeleteError) {
      const diagnostic = reportBookingQueryFailure(route, "availability_blocks decline cleanup", blockDeleteError);
      return bookingErrorResponse(route, "Booking declined, but availability could not be released.", 500, [diagnostic]);
    }
    return NextResponse.json({
      success: true,
      status: "cancelled",
      refundedPaise: booking.rental_paise + booking.renter_fee_paise,
      depositRefundedPaise,
    });
  } catch (error) {
    if (error instanceof BookingOperationError) {
      return bookingErrorResponse(route, error.message, error.status, error.diagnostics);
    }
    return unexpectedBookingError(route, "Could not process the booking decision.", error);
  }
}
