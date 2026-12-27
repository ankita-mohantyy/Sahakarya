import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { recomputeShareScore } from "@/lib/sharescore";

export async function POST(request: Request) {
  const client = await createServerClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) return NextResponse.json({ error: "Sign in to submit a rating." }, { status: 401 });

  const body = await request.json().catch(() => null) as {
    bookingId?: string;
    stars?: number;
    comment?: string;
    wouldHaveBought?: "yes" | "no" | "not_sure";
  } | null;
  if (!body?.bookingId || !Number.isInteger(body.stars) || body.stars! < 1 || body.stars! > 5) {
    return NextResponse.json({ error: "Choose a rating from 1 to 5." }, { status: 400 });
  }

  const booking = await supabaseAdmin
    .from("bookings")
    .select("id, borrower_id, lender_id, status")
    .eq("id", body.bookingId)
    .maybeSingle();
  if (booking.error) return NextResponse.json({ error: "Could not load this booking." }, { status: 500 });
  if (!booking.data) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  if (booking.data.status !== "completed") return NextResponse.json({ error: "Ratings are available only after completion." }, { status: 409 });
  if (booking.data.borrower_id !== auth.user.id && booking.data.lender_id !== auth.user.id) {
    return NextResponse.json({ error: "You are not a participant in this booking." }, { status: 403 });
  }
  const rateeId = booking.data.borrower_id === auth.user.id ? booking.data.lender_id : booking.data.borrower_id;

  const existing = await supabaseAdmin
    .from("ratings")
    .select("id")
    .eq("booking_id", body.bookingId)
    .eq("rater_id", auth.user.id)
    .maybeSingle();
  if (existing.error) return NextResponse.json({ error: "Could not verify the existing rating." }, { status: 500 });
  if (existing.data) return NextResponse.json({ error: "You have already rated this exchange." }, { status: 409 });

  const rating = await supabaseAdmin
    .from("ratings")
    .insert({
      booking_id: body.bookingId,
      rater_id: auth.user.id,
      ratee_id: rateeId,
      stars: body.stars,
      comment: body.comment?.trim() || null,
    })
    .select("id")
    .single();
  if (rating.error) return NextResponse.json({ error: "Could not save the rating." }, { status: 500 });

  if (booking.data.borrower_id === auth.user.id && body.wouldHaveBought) {
    if (!["yes", "no", "not_sure"].includes(body.wouldHaveBought)) {
      return NextResponse.json({ error: "Choose Yes, No, or Not sure." }, { status: 400 });
    }
    const impact = await supabaseAdmin
      .from("impact_responses")
      .upsert({ booking_id: body.bookingId, would_have_bought: body.wouldHaveBought }, { onConflict: "booking_id" });
    if (impact.error) return NextResponse.json({ error: "The rating was saved, but the impact response could not be saved." }, { status: 500 });
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: auth.user.id,
    entity: "rating",
    entity_id: rating.data.id,
    action: "rating_submitted",
    payload: { booking_id: body.bookingId, stars: body.stars },
  });

  await recomputeShareScore(auth.user.id);
  await recomputeShareScore(rateeId);
  return NextResponse.json({ success: true });
}
