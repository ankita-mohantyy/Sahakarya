import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { formatRs } from "@/lib/money";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/roles";
import { createServerClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function AdminClaimsPage() {
  const client = await createServerClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) {
    console.error("[admin/claims page] auth.getUser failed", authError);
    return <p role="alert" className="border border-madder/30 bg-paper p-4 text-madder">Could not verify your session.</p>;
  }
  if (!auth.user) redirect("/login?next=%2Fadmin%2Fclaims");
  let admin = false;
  try {
    admin = await isAdmin(auth.user, supabaseAdmin);
  } catch (error) {
    console.error("[admin/claims page] admin lookup failed", error);
    return <p role="alert" className="border border-madder/30 bg-paper p-4 text-madder">Could not verify admin access.</p>;
  }
  if (!admin) redirect("/?roleNotice=admin");

  const { data: claims, error } = await supabaseAdmin
    .from("damage_claims")
    .select("id, booking_id, description, claimed_amount_paise, status, created_at")
    .eq("status", "open")
    .order("created_at", { ascending: false });

  if (error) {
    return <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">Could not load the damage claim queue.</p>;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Damage claims</h1>
      {!claims?.length ? (
        <Card><p className="text-sm text-slate-600">No open damage claims.</p></Card>
      ) : (
        <div className="space-y-3">
          {claims.map((claim) => {
            const deliberate = /\b(deliberate|intentional|stolen|loss|lost)\b/i.test(claim.description);
            return (
              <Card className="space-y-2" key={claim.id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{formatRs(claim.claimed_amount_paise)}</p>
                    <p className="text-sm text-slate-700">{claim.description}</p>
                  </div>
                  <Badge>{claim.status}</Badge>
                </div>
                {deliberate && <Badge className="border-amber-300 bg-amber-50 text-amber-900">Flag for review: deliberate damage or loss</Badge>}
                <Link className="inline-flex min-h-11 items-center rounded-lg bg-emerald-700 px-4 font-semibold text-white" href={`/admin/claims/${claim.id}`}>
                  Review claim
                </Link>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
