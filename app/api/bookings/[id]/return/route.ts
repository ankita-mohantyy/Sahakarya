import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { applyBookingTransition } from "@/lib/booking-state";
import { refundDeposit } from "@/lib/deposit";
import type { Json } from "@/lib/types";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const client = await createServerClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) return NextResponse.json({ error: "Sign in to record a return." }, { status: 401 });
  const { id } = await context.params;
  const bookingResult = await supabaseAdmin
    .from("bookings")
    .select("id, borrower_id, lender_id, status")
    .eq("id", id)
    .maybeSingle();
  if (bookingResult.error) return NextResponse.json({ error: "Could not load this booking." }, { status: 500 });
  const booking = bookingResult.data;
  if (!booking || (booking.borrower_id !== auth.user.id && booking.lender_id !== auth.user.id)) {
    return NextResponse.json({ error: "You are not a participant in this booking." }, { status: 403 });
  }

  let action = "submit";
  let body: Record<string, unknown> = {};
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
    action = typeof body.action === "string" ? body.action : "submit";
  }

  if (action === "no_damage") {
    if (booking.lender_id !== auth.user.id) return NextResponse.json({ error: "Only the lender can confirm no damage." }, { status: 403 });
    if (!["handed_over", "returned"].includes(booking.status)) return NextResponse.json({ error: "The booking cannot be completed from this state." }, { status: 409 });

    const checkoutAndReturn = await supabaseAdmin
      .from("condition_records")
      .select("stage, condition_photos(id)")
      .eq("booking_id", id)
      .in("stage", ["checkout", "return"]);
    if (checkoutAndReturn.error) return NextResponse.json({ error: "Could not verify condition photos." }, { status: 500 });
    const records = checkoutAndReturn.data as unknown as Array<{ stage: string; condition_photos: Array<{ id: string }> }>;
    if (!records.some((record) => record.stage === "checkout" && record.condition_photos.length > 0) ||
        !records.some((record) => record.stage === "return" && record.condition_photos.length > 0)) {
      return NextResponse.json({ error: "Both checkout and return photo records are required." }, { status: 400 });
    }

    await refundDeposit(id);
    if (booking.status === "handed_over") {
      await applyBookingTransition({ bookingId: id, from: "handed_over", to: "returned", actorId: auth.user.id, actorRole: "lender", payload: { no_damage: true } });
    }
    await applyBookingTransition({ bookingId: id, from: "returned", to: "completed", actorId: auth.user.id, actorRole: "system", payload: { no_damage: true } });
    await supabaseAdmin.from("audit_log").insert({
      actor_id: auth.user.id,
      entity: "booking",
      entity_id: id,
      action: "deposit_refunded",
      payload: { reason: "no_damage_confirmed" },
    });
    return NextResponse.json({ success: true, status: "completed" });
  }

  if (!["handed_over", "returned"].includes(booking.status)) {
    return NextResponse.json({ error: "Return photos can only be recorded after handover." }, { status: 409 });
  }
  const duplicate = await supabaseAdmin
    .from("condition_records")
    .select("id")
    .eq("booking_id", id)
    .eq("stage", "return")
    .eq("submitted_by", auth.user.id)
    .maybeSingle();
  if (duplicate.error) return NextResponse.json({ error: "Could not verify the existing return record." }, { status: 500 });
  if (duplicate.data) return NextResponse.json({ error: "You have already submitted this return record." }, { status: 409 });

  const form = await request.formData();
  const photos = form.getAll("photos").filter((value): value is File => value instanceof File);
  if (photos.length === 0) return NextResponse.json({ error: "At least one return photo is required." }, { status: 400 });
  let checklist: Record<string, unknown> = {};
  try {
    const rawChecklist = form.get("checklist");
    checklist = typeof rawChecklist === "string" ? JSON.parse(rawChecklist) : {};
  } catch {
    return NextResponse.json({ error: "The condition checklist is invalid." }, { status: 400 });
  }
  const notes = form.get("notes");

  const recordResult = await supabaseAdmin
    .from("condition_records")
    .insert({
      booking_id: id,
      stage: "return",
      submitted_by: auth.user.id,
      checklist: checklist as Json,
      notes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
    })
    .select("id")
    .single();
  if (recordResult.error) return NextResponse.json({ error: "Could not create the return record." }, { status: 500 });
  const recordId = recordResult.data.id;

  try {
    for (const photo of photos) {
      const bytes = new Uint8Array(await photo.arrayBuffer());
      const path = `${recordId}/${crypto.randomUUID()}.jpg`;
      const upload = await supabaseAdmin.storage.from("condition-photos").upload(path, bytes, {
        contentType: photo.type || "image/jpeg",
        upsert: false,
      });
      if (upload.error) throw new Error(upload.error.message);
      const photoResult = await supabaseAdmin.from("condition_photos").insert({ record_id: recordId, url: path });
      if (photoResult.error) throw new Error(photoResult.error.message);
    }
  } catch (error) {
    await supabaseAdmin.from("condition_records").delete().eq("id", recordId);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not upload return photos." }, { status: 500 });
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: auth.user.id,
    entity: "condition_record",
    entity_id: recordId,
    action: "return_submitted",
    payload: { booking_id: id, stage: "return", photo_count: photos.length },
  });
  return NextResponse.json({ success: true, recordId });
}
