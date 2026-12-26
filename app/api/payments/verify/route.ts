import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { bookingErrorResponse, reportBookingQueryFailure, unexpectedBookingError } from "@/app/api/bookings/_errors";
import { finalizeSuccessfulPayment } from "@/lib/payment-finalize";
import { BookingOperationError } from "@/lib/booking-quote";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getRazorpayTestCredentials } from "@/lib/razorpay-test";

const route = "api/payments/verify";

function validSignature(orderId: string, paymentId: string, supplied: string, secret: string): boolean {
  const expected = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(supplied, "hex");
  } catch {
    return false;
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function POST(request: Request) {
  try {
    const client = await createServerClient();
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError) {
      console.error(`[${route}] auth.getUser failed`, authError);
      return bookingErrorResponse(route, "Could not verify your session.", 401, [authError]);
    }
    if (!auth.user) return NextResponse.json({ error: "Sign in to verify payment." }, { status: 401 });

    let body: unknown;
    try {
      body = await request.json();
    } catch (error) {
      return bookingErrorResponse(route, "Request body must be valid JSON.", 400, [{ message: String(error) }]);
    }
    if (!body || typeof body !== "object") return bookingErrorResponse(route, "Invalid payment verification request.", 400);
    const values = body as Record<string, unknown>;
    if (typeof values.bookingId !== "string" || typeof values.razorpay_order_id !== "string"
      || typeof values.razorpay_payment_id !== "string" || typeof values.razorpay_signature !== "string") {
      return bookingErrorResponse(route, "Payment verification fields are required.", 400);
    }

    const { data: booking, error: bookingError } = await supabaseAdmin
      .from("bookings")
      .select("id, borrower_id, payment_ref")
      .eq("id", values.bookingId)
      .maybeSingle();
    if (bookingError) {
      const diagnostic = reportBookingQueryFailure(route, "bookings ownership lookup", bookingError);
      return bookingErrorResponse(route, "Could not verify booking ownership.", 500, [diagnostic]);
    }
    if (!booking || booking.borrower_id !== auth.user.id || booking.payment_ref !== values.razorpay_order_id) {
      return bookingErrorResponse(route, "This payment does not match your booking.", 403);
    }

    const { keySecret: secret } = getRazorpayTestCredentials();
    if (!validSignature(values.razorpay_order_id, values.razorpay_payment_id, values.razorpay_signature, secret)) {
      return bookingErrorResponse(route, "Payment signature is invalid.", 400);
    }

    const result = await finalizeSuccessfulPayment(values.razorpay_order_id, values.razorpay_payment_id, auth.user.id);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof BookingOperationError) {
      return bookingErrorResponse(route, error.message, error.status, error.diagnostics);
    }
    return unexpectedBookingError(route, "Could not verify the payment.", error);
  }
}
