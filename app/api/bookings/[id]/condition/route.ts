import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const client = await createServerClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) return NextResponse.json({ error: "Sign in to view condition photos." }, { status: 401 });
  const { id } = await context.params;
  const booking = await supabaseAdmin
    .from("bookings")
    .select("id, borrower_id, lender_id")
    .eq("id", id)
    .maybeSingle();
  if (booking.error) return NextResponse.json({ error: "Could not load this booking." }, { status: 500 });
  if (!booking.data || (booking.data.borrower_id !== auth.user.id && booking.data.lender_id !== auth.user.id)) {
    return NextResponse.json({ error: "You are not a participant in this booking." }, { status: 403 });
  }

  const records = await supabaseAdmin
    .from("condition_records")
    .select("stage, condition_photos(url)")
    .eq("booking_id", id)
    .in("stage", ["checkout", "return"]);
  if (records.error) return NextResponse.json({ error: "Could not load condition photos." }, { status: 500 });
  const result: { checkoutPhotos: string[]; returnPhotos: string[] } = { checkoutPhotos: [], returnPhotos: [] };
  for (const record of records.data as unknown as Array<{ stage: "checkout" | "return"; condition_photos: Array<{ url: string }> }>) {
    for (const photo of record.condition_photos) {
      const signed = await supabaseAdmin.storage.from("condition-photos").createSignedUrl(photo.url, 3600);
      if (!signed.error && signed.data?.signedUrl) {
        if (record.stage === "checkout") result.checkoutPhotos.push(signed.data.signedUrl);
        else result.returnPhotos.push(signed.data.signedUrl);
      }
    }
  }
  return NextResponse.json(result);
}
