import "server-only";
import { applyBookingTransition } from "@/lib/booking-state";
import { BookingOperationError, getBookingConfig } from "@/lib/booking-quote";
import { holdDeposit } from "@/lib/deposit";
import { reportBookingQueryFailure } from "@/app/api/bookings/_errors";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function finalizeSuccessfulPayment(orderId: string, paymentId: string, actorId: string | null) {
  const { data: booking, error: bookingError } = await supabaseAdmin
    .from("bookings")
    .select("id, item_id, borrower_id, lender_id, start_date, end_date, status, deposit_paise, payment_ref")
    .eq("payment_ref", orderId)
    .maybeSingle();
  if (bookingError) {
    const diagnostic = reportBookingQueryFailure("lib/payment-finalize", "bookings order lookup", bookingError);
    throw new BookingOperationError("Could not find the booking for this payment.", 500, [diagnostic]);
  }
  if (!booking) throw new Error("No booking matches this payment order.");
  if (booking.status === "cancelled" || booking.status === "disputed") {
    throw new Error("This booking cannot be confirmed after cancellation or dispute.");
  }

  const config = await getBookingConfig();
  let finalStatus = booking.status;
  if (booking.status === "requested" && config.autoAccept) {
    await applyBookingTransition({
      bookingId: booking.id,
      from: "requested",
      to: "confirmed",
      actorId,
      actorRole: "system",
      payload: { reason: "successful_payment" },
    });
    finalStatus = "confirmed";
  }

  const { error: paymentAuditError } = await supabaseAdmin.from("audit_log").insert({
    actor_id: actorId,
    entity: "booking",
    entity_id: booking.id,
    action: "payment_succeeded",
    payload: { order_id: orderId, payment_id: paymentId },
  });
  if (paymentAuditError) {
    const diagnostic = reportBookingQueryFailure("lib/payment-finalize", "audit_log payment success insert", paymentAuditError);
    throw new BookingOperationError("Could not record the successful payment.", 500, [diagnostic]);
  }

  const { data: existingBlock, error: blockLookupError } = await supabaseAdmin
    .from("availability_blocks")
    .select("id")
    .eq("item_id", booking.item_id)
    .eq("start_date", booking.start_date)
    .eq("end_date", booking.end_date)
    .eq("reason", "booked")
    .maybeSingle();
  if (blockLookupError) {
    const diagnostic = reportBookingQueryFailure("lib/payment-finalize", "availability_blocks lookup", blockLookupError);
    throw new BookingOperationError("Could not check the booking date block.", 500, [diagnostic]);
  }
  if (!existingBlock) {
    const { error: blockError } = await supabaseAdmin.from("availability_blocks").insert({
      item_id: booking.item_id,
      start_date: booking.start_date,
      end_date: booking.end_date,
      reason: "booked",
    });
    if (blockError) {
      const diagnostic = reportBookingQueryFailure("lib/payment-finalize", "availability_blocks insert", blockError);
      throw new BookingOperationError("Payment succeeded, but the availability block could not be recorded.", 500, [diagnostic]);
    }
  }

  await holdDeposit(booking.id);
  return { bookingId: booking.id, status: finalStatus };
}
