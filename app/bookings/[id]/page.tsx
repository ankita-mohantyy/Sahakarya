import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { LoanSlip } from "@/components/ui/LoanSlip";
import { CancelBookingButton } from "@/components/bookings/CancelBookingButton";
import { BookingDecisionButtons } from "@/components/bookings/BookingDecisionButtons";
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

const statusLabels = ["requested", "confirmed", "handed_over", "returned", "completed", "cancelled", "disputed"] as const;

export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await createServerClient();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) {
    console.error("[booking detail] auth.getUser failed", authError);
    return <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">Could not verify your session.</p>;
  }
  if (!auth.user) return <p className="rounded-lg bg-slate-100 p-4 text-slate-700">Sign in to view this booking.</p>;

  const { data: booking, error: bookingError } = await client.from("bookings").select("*").eq("id", id).maybeSingle();
  if (bookingError) {
    console.error("[booking detail] bookings query failed", {
      message: bookingError.message, details: bookingError.details, hint: bookingError.hint, code: bookingError.code,
    });
    return <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">Could not load this booking.</p>;
  }
  if (!booking) notFound();

  const [itemResult, profileResult, timelineResult] = await Promise.all([
    supabaseAdmin.from("items").select("id, title").eq("id", booking.item_id).maybeSingle(),
    profiles.from("public_profiles").select("id, name").in("id", [booking.borrower_id, booking.lender_id]),
    supabaseAdmin.from("audit_log").select("action, payload, created_at")
      .eq("entity", "booking").eq("entity_id", id).order("created_at"),
  ]);
  if (itemResult.error) console.error("[booking detail] item query failed", {
    message: itemResult.error.message, details: itemResult.error.details, hint: itemResult.error.hint, code: itemResult.error.code,
  });
  if (profileResult.error) console.error("[booking detail] public_profiles query failed", {
    message: profileResult.error.message, details: profileResult.error.details, hint: profileResult.error.hint, code: profileResult.error.code,
  });
  if (timelineResult.error) console.error("[booking detail] audit_log query failed", {
    message: timelineResult.error.message, details: timelineResult.error.details, hint: timelineResult.error.hint, code: timelineResult.error.code,
  });
  const profileNames = new Map((profileResult.data ?? []).map((profile) => [profile.id, profile.name]));
  const borrower = booking.borrower_id === auth.user.id;
  const otherId = borrower ? booking.lender_id : booking.borrower_id;
  const statusPosition = statusLabels.indexOf(booking.status);

  return (
    <div className="space-y-4">
      <Link className="text-sm font-semibold text-emerald-800 underline" href="/bookings">← All bookings</Link>
      <div className="flex items-start justify-between gap-3">
        <div><p className="text-sm text-emerald-800">{borrower ? "Borrowing from" : "Lent to"} {profileNames.get(otherId) || "Sahakarya member"}</p><h1 className="mt-1 text-2xl font-bold">{itemResult.data?.title ?? "Booking details"}</h1></div>
        <Badge>{booking.status.replace("_", " ")}</Badge>
      </div>
      {(itemResult.error || profileResult.error || timelineResult.error) && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Some details or timeline events could not be loaded.</p>}

      <LoanSlip className="space-y-3 p-5" stamp={booking.status === "completed" ? "returned" : booking.status === "disputed" ? "disputed" : undefined}>
        <div className="pr-28">
          <h2 className="font-semibold">Booking summary</h2>
          <p className="mt-1 text-sm text-slate-600">{booking.start_date} to {booking.end_date}</p>
          <p className="text-sm text-slate-600">{booking.days} days</p>
        </div>
        <MoneyLine label="Rental" value={booking.rental_paise} />
        <MoneyLine label="Renter fee" value={booking.renter_fee_paise} />
        <MoneyLine label="Fees paid" value={booking.rental_paise + booking.renter_fee_paise} bold />
        <div className="loan-slip__perforation my-3" />
        <MoneyLine label="Refundable deposit (held separately)" value={booking.deposit_paise} />
      </LoanSlip>

      <LoanSlip className="space-y-3 p-5">
        <h2 className="pr-32 font-semibold">Booking timeline</h2>
        <ol className="space-y-2">
          {statusLabels.map((status, index) => {
            const current = booking.status === status;
            const completed = statusPosition >= 0 && index < statusPosition;
            const relevant = current || completed;
            return <li className={`flex items-center gap-3 text-sm ${relevant ? "text-emerald-900" : "text-slate-400"}`} key={status}>
              <span aria-hidden="true" className={`h-3 w-3 rounded-full ${current ? "bg-emerald-700 ring-4 ring-emerald-100" : completed ? "bg-emerald-500" : "bg-slate-300"}`} />
              <span className="capitalize">{status.replace("_", " ")}</span>{current && <span className="font-semibold">(current)</span>}
            </li>;
          })}
        </ol>
        {timelineResult.data?.map((event, index) => (
          <p className="border-t border-indigo/10 pt-2 text-xs text-slate-600" key={`${event.created_at}-${index}`}>
          <span className="block">{event.action.replaceAll("_", " ")}</span>
          <time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString()}</time>
          </p>
        ))}
      </LoanSlip>

      <div className="flex flex-wrap gap-2">
        {booking.status === "confirmed" && <ActionLink href={`/bookings/${id}/handover`}>Record handover</ActionLink>}
        {booking.status === "handed_over" && <><ActionLink href={`/bookings/${id}/return`}>Record return</ActionLink><ActionLink href={`/bookings/${id}/claim`}>Report damage</ActionLink></>}
        {booking.status === "completed" && <ActionLink href={`/bookings/${id}/rate`}>Rate this exchange</ActionLink>}
        {!borrower && booking.status === "requested" && <BookingDecisionButtons bookingId={id} />}
        {(booking.status === "requested" || booking.status === "confirmed") && <CancelBookingButton bookingId={id} />}
      </div>
    </div>
  );
}

function MoneyLine({ label, value, bold = false }: { label: string; value: number; bold?: boolean }) {
  return <p className={`flex justify-between gap-3 text-sm ${bold ? "font-bold" : ""}`}><span>{label}</span><span>{formatRs(value)}</span></p>;
}

function ActionLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link className="inline-flex min-h-11 items-center rounded-lg bg-emerald-700 px-4 font-semibold text-white" href={href}>{children}</Link>;
}
