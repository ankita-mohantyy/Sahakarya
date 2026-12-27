import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { LoanSlip } from "@/components/ui/LoanSlip";
import { formatRs } from "@/lib/money";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Database } from "@/lib/types";
import type { SupabaseClient } from "@supabase/supabase-js";

type PublicProfile = Pick<Database["public"]["Tables"]["users"]["Row"], "id" | "name">;
type ProfileDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Views"> & {
    Views: Database["public"]["Views"] & { public_profiles: { Row: PublicProfile; Relationships: [] } };
  };
};
const profiles = supabaseAdmin as unknown as SupabaseClient<ProfileDatabase>;

export default async function BookingsPage() {
  const client = await createServerClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) {
    console.error("[bookings page] auth.getUser failed", authError);
    return <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">Could not verify your session.</p>;
  }
  if (!auth.user) return <p className="rounded-lg bg-slate-100 p-4 text-slate-700">Sign in to view your bookings.</p>;

  const { data: bookings, error: bookingsError } = await client.from("bookings")
    .select("*")
    .or(`borrower_id.eq.${auth.user.id},lender_id.eq.${auth.user.id}`)
    .order("created_at", { ascending: false });
  if (bookingsError) {
    console.error("[bookings page] bookings query failed", {
      message: bookingsError.message, details: bookingsError.details, hint: bookingsError.hint, code: bookingsError.code,
    });
    return <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">Could not load your bookings.</p>;
  }
  if (!bookings?.length) {
    return <div className="space-y-4"><h1 className="text-2xl font-bold">Your bookings</h1><p className="rounded-lg bg-slate-100 p-4 text-slate-700">You have no bookings yet.</p><Link className="inline-flex min-h-11 items-center rounded-lg bg-emerald-700 px-4 font-semibold text-white" href="/search">Find an item</Link></div>;
  }

  const itemIds = [...new Set(bookings.map((booking) => booking.item_id))];
  const profileIds = [...new Set(bookings.flatMap((booking) => [booking.borrower_id, booking.lender_id]))];
  const [itemsResult, profileResult] = await Promise.all([
    supabaseAdmin.from("items").select("id, title").in("id", itemIds),
    profiles.from("public_profiles").select("id, name").in("id", profileIds),
  ]);
  if (itemsResult.error) console.error("[bookings page] items query failed", {
    message: itemsResult.error.message, details: itemsResult.error.details, hint: itemsResult.error.hint, code: itemsResult.error.code,
  });
  if (profileResult.error) console.error("[bookings page] public_profiles query failed", {
    message: profileResult.error.message, details: profileResult.error.details, hint: profileResult.error.hint, code: profileResult.error.code,
  });
  const itemTitles = new Map((itemsResult.data ?? []).map((item) => [item.id, item.title]));
  const names = new Map((profileResult.data ?? []).map((profile) => [profile.id, profile.name]));

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Your bookings</h1>
      {(itemsResult.error || profileResult.error) && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Some booking details could not be loaded. Refresh or try again later.</p>}
      <div className="grid gap-3">
        {bookings.map((booking) => {
          const borrower = booking.borrower_id === auth.user.id;
          const otherId = borrower ? booking.lender_id : booking.borrower_id;
          return (
            <Link className="block" href={`/bookings/${booking.id}`} key={booking.id}>
              <LoanSlip className="space-y-3 p-4 hover:border-indigo/30 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">{itemTitles.get(booking.item_id) ?? "Shared item"}</h2>
                    <p className="text-sm text-slate-600">{borrower ? "Borrowing from" : "Lent to"} {names.get(otherId) || "Sahakarya member"}</p>
                  </div>
                  <Badge>{booking.status.replace("_", " ")}</Badge>
                </div>
                <p className="text-sm text-slate-700">{booking.start_date} to {booking.end_date} ({booking.days} days)</p>
                <div className="loan-slip__perforation my-2" />
                <p className="flex justify-between gap-3 text-sm"><span>Rental and renter fee</span><span className="font-medium">{formatRs(booking.rental_paise + booking.renter_fee_paise)}</span></p>
                <p className="flex justify-between gap-3 text-sm"><span>Refundable deposit</span><span className="font-medium">{formatRs(booking.deposit_paise)}</span></p>
              </LoanSlip>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
