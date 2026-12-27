import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function GET() {
  const client = await createServerClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) return NextResponse.json({ error: "Sign in to view claims." }, { status: 401 });
  const admin = await supabaseAdmin.from("users").select("is_admin, is_suspended").eq("id", auth.user.id).maybeSingle();
  if (admin.error) return NextResponse.json({ error: "Could not verify admin access." }, { status: 500 });
  if (!admin.data?.is_admin || admin.data.is_suspended) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  const claims = await supabaseAdmin
    .from("damage_claims")
    .select("id, booking_id, description, claimed_amount_paise, status, created_at")
    .eq("status", "open")
    .order("created_at", { ascending: false });
  if (claims.error) return NextResponse.json({ error: "Could not load damage claims." }, { status: 500 });
  return NextResponse.json({ claims: claims.data ?? [] });
}
