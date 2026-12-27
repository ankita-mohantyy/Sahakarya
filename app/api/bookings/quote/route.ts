import { NextResponse } from "next/server";
import { bookingErrorResponse, unexpectedBookingError } from "@/app/api/bookings/_errors";
import { BookingOperationError, calculateBookingQuote } from "@/lib/booking-quote";
import { getPaymentMode } from "@/lib/payment-mode";
import { createServerClient } from "@/lib/supabase/server";

const route = "api/bookings/quote";

export async function POST(request: Request) {
  try {
    const client = await createServerClient();
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError) {
      console.error(`[${route}] auth.getUser failed`, authError);
      return bookingErrorResponse(route, "Could not verify your session.", 401, [authError]);
    }
    if (!auth.user) return NextResponse.json({ error: "Sign in to get a booking quote." }, { status: 401 });

    let body: unknown;
    try {
      body = await request.json();
    } catch (error) {
      return bookingErrorResponse(route, "Request body must be valid JSON.", 400, [{ message: String(error) }]);
    }
    if (!body || typeof body !== "object") return bookingErrorResponse(route, "Invalid quote request.", 400);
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
    return NextResponse.json({
      paymentMode: getPaymentMode(),
      days: result.days,
      ...result.quote,
      startDate: values.startDate,
      endDate: values.endDate,
    });
  } catch (error) {
    if (error instanceof BookingOperationError) {
      return bookingErrorResponse(route, error.message, error.status, error.diagnostics);
    }
    return unexpectedBookingError(route, "Could not calculate the booking quote.", error);
  }
}
