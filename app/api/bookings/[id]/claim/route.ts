import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { applyBookingTransition } from "@/lib/booking-state";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const client = await createServerClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) return NextResponse.json({ error: "Sign in to raise a damage claim." }, { status: 401 });
  const { id } = await context.params;
  const bookingResult = await supabaseAdmin
    .from("bookings")
    .select("id, borrower_id, lender_id, status, deposit_paise")
    .eq("id", id)
    .maybeSingle();
  if (bookingResult.error) return NextResponse.json({ error: "Could not load this booking." }, { status: 500 });
  const booking = bookingResult.data;
  if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  if (booking.lender_id !== auth.user.id) return NextResponse.json({ error: "Only the lender can raise a damage claim." }, { status: 403 });
  if (!["handed_over", "returned"].includes(booking.status)) return NextResponse.json({ error: "A claim can only be raised after handover." }, { status: 409 });

  const existing = await supabaseAdmin
    .from("damage_claims")
    .select("id")
    .eq("booking_id", id)
    .eq("status", "open")
    .maybeSingle();
  if (existing.error) return NextResponse.json({ error: "Could not verify existing claims." }, { status: 500 });
  if (existing.data) return NextResponse.json({ error: "An open damage claim already exists." }, { status: 409 });

  const body = await request.json().catch(() => null) as { description?: string; claimedAmountPaise?: number } | null;
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const claimedAmountPaise = body?.claimedAmountPaise;
  if (!description) return NextResponse.json({ error: "A damage description is required." }, { status: 400 });
  if (typeof claimedAmountPaise !== "number" || !Number.isSafeInteger(claimedAmountPaise) || claimedAmountPaise <= 0) {
    return NextResponse.json({ error: "The claimed amount must be a positive integer number of paise." }, { status: 400 });
  }
  if (claimedAmountPaise > booking.deposit_paise) {
    return NextResponse.json({ error: "The claimed amount cannot exceed the deposit." }, { status: 400 });
  }

  const photos = await supabaseAdmin
    .from("condition_records")
    .select("stage, condition_photos(id)")
    .eq("booking_id", id)
    .in("stage", ["checkout", "return"]);
  if (photos.error) return NextResponse.json({ error: "Could not verify condition photos." }, { status: 500 });
  const records = photos.data as unknown as Array<{ stage: string; condition_photos: Array<{ id: string }> }>;
  if (!records.some((record) => record.stage === "checkout" && record.condition_photos.length > 0) ||
      !records.some((record) => record.stage === "return" && record.condition_photos.length > 0)) {
    return NextResponse.json({ error: "A claim requires both check-out and return photos." }, { status: 400 });
  }

  const claim = await supabaseAdmin
    .from("damage_claims")
    .insert({
      booking_id: id,
      raised_by: auth.user.id,
      description,
      claimed_amount_paise: claimedAmountPaise,
    })
    .select("id")
    .single();
  if (claim.error) return NextResponse.json({ error: "Could not create the damage claim." }, { status: 500 });

  if (booking.status === "handed_over") {
    await applyBookingTransition({
      bookingId: id,
      from: "handed_over",
      to: "returned",
      actorId: auth.user.id,
      actorRole: "lender",
      payload: { damage_claim_id: claim.data.id },
    });
  }
  await applyBookingTransition({
    bookingId: id,
    from: "returned",
    to: "disputed",
    actorId: auth.user.id,
    actorRole: "lender",
    payload: { damage_claim_id: claim.data.id },
  });
  await supabaseAdmin.from("audit_log").insert({
    actor_id: auth.user.id,
    entity: "damage_claim",
    entity_id: claim.data.id,
    action: "claim_created",
    payload: { booking_id: id, claimed_amount_paise: claimedAmountPaise },
  });
  return NextResponse.json({ success: true, claimId: claim.data.id, status: "disputed" });
}
