import { redirect } from "next/navigation";
import { DashboardViews, type DashboardBooking, type DashboardListing } from "@/components/dashboard/DashboardViews";
import { canBorrow, canLend, getUserRole } from "@/lib/roles";
import { getImpactSummary } from "@/lib/impact";
import { formatRs } from "@/lib/money";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export default async function DashboardPage() {
  const client = await createServerClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) {
    console.error("[dashboard] auth.getUser failed", authError);
    return <p role="alert">Could not verify your session.</p>;
  }
  if (!auth.user) redirect("/login?next=%2Fdashboard");

  const role = await getUserRole(auth.user.id, supabaseAdmin);
  if (!role) redirect("/profile?roleNotice=role");

  const [bookingsResult, listingsResult] = await Promise.all([
    supabaseAdmin.from("bookings")
      .select("id, item_id, borrower_id, lender_id, start_date, end_date, status, rental_paise, lender_commission_paise, deposit_paise, created_at")
      .or(`borrower_id.eq.${auth.user.id},lender_id.eq.${auth.user.id}`)
      .order("start_date", { ascending: true }),
    canLend(role)
      ? supabaseAdmin.from("items").select("id, title, status").eq("owner_id", auth.user.id).order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (bookingsResult.error || listingsResult.error) {
    console.error("[dashboard] account data query failed", {
      bookings: bookingsResult.error?.message,
      listings: listingsResult.error?.message,
    });
    return <p role="alert">Could not load your dashboard. Refresh and try again.</p>;
  }

  const bookings = bookingsResult.data ?? [];
  const listings = (listingsResult.data ?? []) as DashboardListing[];
  const itemIds = [...new Set(bookings.map((booking) => booking.item_id))];
  const itemTitlesResult = itemIds.length
    ? await supabaseAdmin.from("items").select("id, title").in("id", itemIds)
    : { data: [], error: null };
  if (itemTitlesResult.error) {
    console.error("[dashboard] item title query failed", itemTitlesResult.error.message);
    return <p role="alert">Could not load booking item names. Refresh and try again.</p>;
  }
  const titleById = new Map((itemTitlesResult.data ?? []).map((item) => [item.id, item.title]));
  const bookingViews: DashboardBooking[] = bookings.map((booking) => ({
    id: booking.id,
    itemTitle: titleById.get(booking.item_id) ?? "Shared item",
    startDate: booking.start_date,
    endDate: booking.end_date,
    status: booking.status,
  }));
  const borrowerBookings = bookings.filter((booking) => booking.borrower_id === auth.user.id);
  const lenderBookings = bookings.filter((booking) => booking.lender_id === auth.user.id);
  const completedEarningsPaise = lenderBookings
    .filter((booking) => booking.status === "completed")
    .reduce((sum, booking) => sum + booking.rental_paise - booking.lender_commission_paise, 0);

  let heldDepositPaise = 0;
  if (canBorrow(role) && borrowerBookings.length) {
    const ledgerResult = await supabaseAdmin.from("deposit_ledger")
      .select("entry_type, amount_paise")
      .in("booking_id", borrowerBookings.map((booking) => booking.id));
    if (ledgerResult.error) {
      console.error("[dashboard] deposit ledger query failed", ledgerResult.error.message);
      return <p role="alert">Could not load held deposits. Refresh and try again.</p>;
    }
    heldDepositPaise = (ledgerResult.data ?? []).reduce((sum, entry) => {
      return sum + (entry.entry_type === "hold" ? entry.amount_paise : -entry.amount_paise);
    }, 0);
    heldDepositPaise = Math.max(0, heldDepositPaise);
  }

  let estimatedSavings = "₹0";
  if (canBorrow(role)) {
    try {
      const impact = await getImpactSummary({ userId: auth.user.id });
      estimatedSavings = formatRs(impact.estimatedSavingsPaise);
    } catch (error) {
      console.error("[dashboard] impact summary query failed", error);
      return <p role="alert">Could not calculate estimated savings. Refresh and try again.</p>;
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-heading text-3xl font-bold sm:text-4xl">Your dashboard</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-soft">Track the items you share and the loans you make with neighbours.</p>
      </header>
      <DashboardViews
        borrower={{
          bookings: bookingViews.filter((booking) => borrowerBookings.some((row) => row.id === booking.id)),
          heldDeposit: formatRs(heldDepositPaise),
          estimatedSavings,
        }}
        lender={{
          bookings: bookingViews.filter((booking) => lenderBookings.some((row) => row.id === booking.id)),
          listings,
          earnings: formatRs(completedEarningsPaise),
        }}
        role={role}
      />
    </div>
  );
}
