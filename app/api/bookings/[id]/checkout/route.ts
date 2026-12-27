import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { applyBookingTransition } from "@/lib/booking-state";
import type { Json } from "@/lib/types";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const client = await createServerClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) return NextResponse.json({ error: "Sign in to record handover." }, { status: 401 });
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
  if (booking.status !== "confirmed") return NextResponse.json({ error: "Handover can only be recorded for a confirmed booking." }, { status: 409 });

  const duplicate = await supabaseAdmin
    .from("condition_records")
    .select("id")
    .eq("booking_id", id)
    .eq("stage", "checkout")
    .eq("submitted_by", auth.user.id)
    .maybeSingle();
  if (duplicate.error) return NextResponse.json({ error: "Could not verify the existing handover record." }, { status: 500 });
  if (duplicate.data) return NextResponse.json({ error: "You have already submitted this handover record." }, { status: 409 });

  const form = await request.formData();
  const photos = form.getAll("photos").filter((value): value is File => value instanceof File);
  if (photos.length === 0) return NextResponse.json({ error: "At least one checkout photo is required." }, { status: 400 });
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
      stage: "checkout",
      submitted_by: auth.user.id,
      checklist: checklist as Json,
      notes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
    })
    .select("id")
    .single();
  if (recordResult.error) return NextResponse.json({ error: "Could not create the handover record." }, { status: 500 });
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
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not upload handover photos." }, { status: 500 });
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: auth.user.id,
    entity: "condition_record",
    entity_id: recordId,
    action: "handover_submitted",
    payload: { booking_id: id, stage: "checkout", photo_count: photos.length },
  });

  const participants = await supabaseAdmin
    .from("condition_records")
    .select("submitted_by")
    .eq("booking_id", id)
    .eq("stage", "checkout");
  const submittedIds = new Set((participants.data ?? []).map((row) => row.submitted_by));
  if (submittedIds.has(booking.borrower_id) && submittedIds.has(booking.lender_id)) {
    await applyBookingTransition({
      bookingId: id,
      from: "confirmed",
      to: "handed_over",
      actorId: auth.user.id,
      actorRole: "admin",
      payload: { stage: "checkout", both_participants_submitted: true },
    });
  }

  return NextResponse.json({ success: true, recordId, status: submittedIds.size === 2 ? "handed_over" : "confirmed" });
}
