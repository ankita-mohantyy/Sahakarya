import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { bookingErrorResponse, unexpectedBookingError } from "@/app/api/bookings/_errors";
import { finalizeSuccessfulPayment } from "@/lib/payment-finalize";
import { BookingOperationError } from "@/lib/booking-quote";
import { getRazorpayTestCredentials } from "@/lib/razorpay-test";

const route = "api/payments/webhook";

export async function POST(request: Request) {
  try {
    const bodyText = await request.text();
    const signature = request.headers.get("x-razorpay-signature");
    if (!signature) return bookingErrorResponse(route, "Missing webhook signature.", 400);
    const { keySecret: secret } = getRazorpayTestCredentials();

    const expected = createHmac("sha256", secret).update(bodyText).digest();
    const actual = Buffer.from(signature, "hex");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      return bookingErrorResponse(route, "Webhook signature is invalid.", 400);
    }

    let event: unknown;
    try {
      event = JSON.parse(bodyText);
    } catch (error) {
      return bookingErrorResponse(route, "Webhook body is not valid JSON.", 400, [{ message: String(error) }]);
    }
    if (!event || typeof event !== "object") return bookingErrorResponse(route, "Webhook event is invalid.", 400);
    const root = event as Record<string, unknown>;
    if (root.event !== "payment.captured" && root.event !== "order.paid") {
      return NextResponse.json({ received: true });
    }
    const payload = root.payload as Record<string, unknown> | undefined;
    const paymentEntity = (payload?.payment as Record<string, unknown> | undefined)?.entity as Record<string, unknown> | undefined;
    const orderEntity = (payload?.order as Record<string, unknown> | undefined)?.entity as Record<string, unknown> | undefined;
    const orderId = paymentEntity?.order_id ?? orderEntity?.id;
    const paymentId = paymentEntity?.id;
    if (typeof orderId !== "string" || typeof paymentId !== "string") {
      if (root.event === "order.paid") return NextResponse.json({ received: true });
      return bookingErrorResponse(route, "The successful payment event is missing its order or payment reference.", 400);
    }
    const result = await finalizeSuccessfulPayment(orderId, paymentId, null);
    return NextResponse.json({ received: true, ...result });
  } catch (error) {
    if (error instanceof BookingOperationError) {
      return bookingErrorResponse(route, error.message, error.status, error.diagnostics);
    }
    return unexpectedBookingError(route, "Could not process the payment webhook.", error);
  }
}
