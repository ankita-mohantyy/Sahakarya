import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { PhotoCompare } from "@/components/trust/PhotoCompare";
import { formatRs } from "@/lib/money";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ClaimReviewForm } from "./ClaimReviewForm";
import { createServerClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/roles";
import { redirect } from "next/navigation";

export default async function AdminClaimDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const client = await createServerClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) {
    console.error("[admin/claims/[id] page] auth.getUser failed", authError);
    return <p role="alert" className="border border-madder/30 bg-paper p-4 text-madder">Could not verify your session.</p>;
  }
  if (!auth.user) redirect("/login?next=%2Fadmin%2Fclaims");
  let admin = false;
  try {
    admin = await isAdmin(auth.user, supabaseAdmin);
  } catch (error) {
    console.error("[admin/claims/[id] page] admin lookup failed", error);
    return <p role="alert" className="border border-madder/30 bg-paper p-4 text-madder">Could not verify admin access.</p>;
  }
  if (!admin) redirect("/?roleNotice=admin");

  const { id } = await params;
  const claimResult = await supabaseAdmin.from("damage_claims").select("*").eq("id", id).maybeSingle();
  if (claimResult.error) return <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">Could not load this claim.</p>;
  if (!claimResult.data) notFound();
  const claim = claimResult.data;

  const [bookingResult, recordsResult] = await Promise.all([
    supabaseAdmin.from("bookings").select("id, borrower_id, lender_id, status, deposit_paise").eq("id", claim.booking_id).maybeSingle(),
    supabaseAdmin.from("condition_records").select("stage, condition_photos(url)").eq("booking_id", claim.booking_id).in("stage", ["checkout", "return"]),
  ]);
  if (bookingResult.error || recordsResult.error) {
    return <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">Could not load claim evidence.</p>;
  }
  if (!bookingResult.data) notFound();

  const checkoutPhotos: string[] = [];
  const returnPhotos: string[] = [];
  for (const record of recordsResult.data as unknown as Array<{ stage: "checkout" | "return"; condition_photos: Array<{ url: string }> }>) {
    for (const photo of record.condition_photos) {
      const signed = await supabaseAdmin.storage.from("condition-photos").createSignedUrl(photo.url, 3600);
      if (!signed.error && signed.data?.signedUrl) {
        if (record.stage === "checkout") checkoutPhotos.push(signed.data.signedUrl);
        else returnPhotos.push(signed.data.signedUrl);
      }
    }
  }
  const deliberate = /\b(deliberate|intentional|stolen|loss|lost)\b/i.test(claim.description);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <h1 className="text-2xl font-bold">Review damage claim</h1>
        <Badge>{claim.status}</Badge>
      </div>
      {deliberate && <Badge className="border-amber-300 bg-amber-50 text-amber-900">Flag for review: deliberate damage or loss</Badge>}
      <Card className="space-y-2">
        <p><span className="font-semibold">Claimed:</span> {formatRs(claim.claimed_amount_paise)}</p>
        <p><span className="font-semibold">Deposit:</span> {formatRs(bookingResult.data.deposit_paise)}</p>
        <p className="text-sm text-slate-700">{claim.description}</p>
      </Card>
      <Card><PhotoCompare checkoutPhotos={checkoutPhotos} returnPhotos={returnPhotos} /></Card>
      {claim.status === "open" ? (
        <Card><ClaimReviewForm claimId={id} claimedAmountPaise={claim.claimed_amount_paise} /></Card>
      ) : (
        <Card><p className="text-sm text-slate-600">This claim was already reviewed.</p></Card>
      )}
    </div>
  );
}
