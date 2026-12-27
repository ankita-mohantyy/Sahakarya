import { randomUUID } from "node:crypto";
import Razorpay from "razorpay";
import { NextResponse } from "next/server";
import { bookingErrorResponse, reportBookingQueryFailure, unexpectedBookingError } from "@/app/api/bookings/_errors";
import { BookingOperationError, calculateBookingQuote } from "@/lib/booking-quote";
import { getPaymentMode } from "@/lib/payment-mode";
import { getRazorpayTestCredentials } from "@/lib/razorpay-test";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { canBorrow, getUserRole } from "@/lib/roles";

const route = "api/bookings";

export async function POST(request: Request) {
  try {
    const client = await createServerClient();
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError) {
      console.error(`[${route}] auth.getUser failed`, authError);
      return bookingErrorResponse(route, "Could not verify your session.", 401, [authError]);
    }
    if (!auth.user) return NextResponse.json({ error: "Sign in to book this item." }, { status: 401 });
    const role = await getUserRole(auth.user.id, supabaseAdmin);
    if (!canBorrow(role)) {
      return NextResponse.json({ error: "Switch to borrowing in your profile to book items." }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch (error) {
      return bookingErrorResponse(route, "Request body must be valid JSON.", 400, [{ message: String(error) }]);
    }
    if (!body || typeof body !== "object") return bookingErrorResponse(route, "Invalid booking request.", 400);
    const values = body as Record<string, unknown>;
    if (typeof values.itemId !== "string" || typeof values.startDate !== "string" || typeof values.endDate !== "string") {
      return bookingErrorResponse(route, "Item and date range are required.", 400);
    }

    const result = await calculateBookingQuote({
      itemId: values.itemId,
      borrowerId: auth.user.id,
      startDate: values.startDate,
      endDate: values.endDate,
    });
    const paymentMode = getPaymentMode();

    const { data: booking, error: bookingError } = await supabaseAdmin
      .from("bookings")
      .insert({
        item_id: result.item.id,
        borrower_id: auth.user.id,
        lender_id: result.item.owner_id,
        start_date: values.startDate,
        end_date: values.endDate,
        days: result.days,
        rental_paise: result.quote.rentalPaise,
        renter_fee_paise: result.quote.renterFeePaise,
        lender_commission_paise: result.quote.lenderCommissionPaise,
        deposit_paise: result.quote.depositPaise,
        status: "requested",
      })
      .select("id")
      .single();
    if (bookingError) {
      const diagnostic = reportBookingQueryFailure(route, "bookings insert", bookingError);
      if (bookingError.code === "23P01" || bookingError.code === "23505") {
        return bookingErrorResponse(route, "These dates are no longer available.", 409, [diagnostic]);
      }
      return bookingErrorResponse(route, "Could not create this booking.", 500, [diagnostic]);
    }

    try {
      let orderId: string;
      let keyId: string | undefined;
      if (paymentMode === "mock") {
        orderId = `mock_order_${randomUUID()}`;
      } else {
        const credentials = getRazorpayTestCredentials();
        keyId = credentials.keyId;
        const razorpay = new Razorpay({ key_id: credentials.keyId, key_secret: credentials.keySecret });
        const order = await razorpay.orders.create({
          amount: result.quote.renterTotalPaise,
          currency: "INR",
          receipt: booking.id,
          notes: { booking_id: booking.id },
        });
        orderId = order.id;
      }
      const { error: referenceError } = await supabaseAdmin
        .from("bookings")
        .update({ payment_ref: orderId })
        .eq("id", booking.id);
      if (referenceError) {
        const diagnostic = reportBookingQueryFailure(route, "bookings payment_ref update", referenceError);
        throw new BookingOperationError("Could not save the payment order reference.", 500, [diagnostic]);
      }
      return NextResponse.json({
        bookingId: booking.id,
        paymentMode,
        orderId,
        amountPaise: result.quote.renterTotalPaise,
        currency: "INR",
        ...(keyId ? { keyId } : {}),
        quote: result.quote,
      }, { status: 201 });
    } catch (error) {
      const { error: cleanupError } = await supabaseAdmin.from("bookings").delete().eq("id", booking.id);
      const diagnostics: unknown[] = error instanceof BookingOperationError ? [...error.diagnostics] : [];
      if (cleanupError) diagnostics.push(reportBookingQueryFailure(route, "bookings cleanup after order failure", cleanupError));
      if (diagnostics.length) {
        throw new BookingOperationError(
          error instanceof Error ? error.message : "Could not start payment.",
          error instanceof BookingOperationError ? error.status : 500,
          diagnostics,
        );
      }
      throw error;
    }
  } catch (error) {
    if (error instanceof BookingOperationError) {
      return bookingErrorResponse(route, error.message, error.status, error.diagnostics);
    }
    return unexpectedBookingError(route, "Could not create the booking payment order.", error);
  }
}
