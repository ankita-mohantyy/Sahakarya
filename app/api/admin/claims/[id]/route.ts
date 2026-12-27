import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { applyBookingTransition } from "@/lib/booking-state";
import { deductFromDeposit, refundDeposit } from "@/lib/deposit";
import { recomputeShareScore } from "@/lib/sharescore";
import { isAdmin } from "@/lib/roles";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const client = await createServerClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) return NextResponse.json({ error: "Sign in to review claims." }, { status: 401 });
  let admin: boolean;
  try {
    admin = await isAdmin(auth.user, supabaseAdmin);
  } catch (error) {
    console.error("[api/admin/claims/[id]] admin lookup failed", error);
    return NextResponse.json({ error: "Could not verify admin access." }, { status: 500 });
  }
  if (!admin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  const { id } = await context.params;
  const claimResult = await supabaseAdmin
    .from("damage_claims")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (claimResult.error) return NextResponse.json({ error: "Could not load the claim." }, { status: 500 });
  const claim = claimResult.data;
  if (!claim) return NextResponse.json({ error: "Claim not found." }, { status: 404 });
  if (claim.status !== "open") return NextResponse.json({ error: "This claim has already been reviewed." }, { status: 409 });

  const body = await request.json().catch(() => null) as {
    decision?: "approve_full" | "approve_partial" | "reject";
    amountPaise?: number;
    note?: string;
  } | null;
  if (!body || !["approve_full", "approve_partial", "reject"].includes(body.decision ?? "")) {
    return NextResponse.json({ error: "Choose full approval, partial approval, or rejection." }, { status: 400 });
  }
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (!note) return NextResponse.json({ error: "A reviewer note is required." }, { status: 400 });

  const booking = await supabaseAdmin
    .from("bookings")
    .select("id, borrower_id, lender_id, status, deposit_paise")
    .eq("id", claim.booking_id)
    .maybeSingle();
  if (booking.error) return NextResponse.json({ error: "Could not load the booking." }, { status: 500 });
  if (!booking.data) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

  let status: "approved_full" | "approved_partial" | "rejected";
  let approvedAmount: number | null = null;

  if (body.decision === "approve_full") {
    status = "approved_full";
    approvedAmount = claim.claimed_amount_paise;
  } else if (body.decision === "approve_partial") {
    status = "approved_partial";
    if (!Number.isSafeInteger(body.amountPaise) || body.amountPaise! <= 0 || body.amountPaise! > claim.claimed_amount_paise) {
      return NextResponse.json({ error: "Partial approval must be a positive amount no greater than the claimed amount." }, { status: 400 });
    }
    if (body.amountPaise! > booking.data.deposit_paise) {
      return NextResponse.json({ error: "The approved amount cannot exceed the deposit." }, { status: 400 });
    }
    approvedAmount = body.amountPaise!;
  } else {
    status = "rejected";
  }

  if (status !== "rejected") await deductFromDeposit(claim.booking_id, approvedAmount!);
  else await refundDeposit(claim.booking_id);
  if (status !== "rejected") await refundDeposit(claim.booking_id);

  const update = await supabaseAdmin
    .from("damage_claims")
    .update({
      status,
      approved_amount_paise: approvedAmount,
      reviewer_id: auth.user.id,
      reviewer_note: note,
      resolved_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("status", "open");
  if (update.error) return NextResponse.json({ error: "Could not save the claim decision." }, { status: 500 });

  await applyBookingTransition({
    bookingId: claim.booking_id,
    from: booking.data.status,
    to: "completed",
    actorId: auth.user.id,
    actorRole: "admin",
    payload: { claim_id: id, decision: status, approved_amount_paise: approvedAmount },
  });
  await supabaseAdmin.from("audit_log").insert({
    actor_id: auth.user.id,
    entity: "damage_claim",
    entity_id: id,
    action: "claim_reviewed",
    payload: { decision: status, approved_amount_paise: approvedAmount, note },
  });

  await recomputeShareScore(booking.data.borrower_id);
  await recomputeShareScore(booking.data.lender_id);
  return NextResponse.json({ success: true, status, approvedAmountPaise: approvedAmount });
}
