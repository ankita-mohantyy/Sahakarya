import "server-only";
import { calculateQuote } from "@/lib/pricing";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { reportBookingQueryFailure } from "@/app/api/bookings/_errors";

export class BookingOperationError extends Error {
  constructor(message: string, readonly status = 400, readonly diagnostics: unknown[] = []) {
    super(message);
    this.name = "BookingOperationError";
  }
}

export function isISODate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function getRentalDays(startDate: string, endDate: string): number {
  return (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000 + 1;
}

export async function getBookingConfig() {
  const { data, error } = await supabaseAdmin
    .from("config")
    .select("key, value")
    .in("key", ["renter_fee_pct", "lender_commission_pct", "auto_accept", "cancellation_cutoff_hours"]);
  if (error) {
    const diagnostic = reportBookingQueryFailure("lib/booking-quote", "config lookup", error);
    throw new BookingOperationError("Could not load booking configuration.", 500, [diagnostic]);
  }
  const values = new Map((data ?? []).map((row) => [row.key, row.value]));
  const renterFeePct = parsePercentage(values.get("renter_fee_pct"), "renter_fee_pct", 10);
  const lenderCommissionPct = parsePercentage(values.get("lender_commission_pct"), "lender_commission_pct", 10);
  const cancellationCutoffHours = parseNonNegativeNumber(values.get("cancellation_cutoff_hours"), "cancellation_cutoff_hours", 24);
  const autoAccept = values.get("auto_accept") === undefined
    ? true
    : parseBoolean(values.get("auto_accept") as string, "auto_accept");
  return { renterFeePct, lenderCommissionPct, cancellationCutoffHours, autoAccept };
}

function parsePercentage(value: string | undefined, key: string, fallback: number): number {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    throw new BookingOperationError(`The ${key} config value is invalid.`, 500);
  }
  return parsed;
}

function parseNonNegativeNumber(value: string | undefined, key: string, fallback: number): number {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new BookingOperationError(`The ${key} config value is invalid.`, 500);
  }
  return parsed;
}

function parseBoolean(value: string, key: string): boolean {
  if (value === "true") return true;
  if (value === "false") return false;
  throw new BookingOperationError(`The ${key} config value must be true or false.`, 500);
}

export async function calculateBookingQuote(input: {
  itemId: string;
  borrowerId: string;
  startDate: string;
  endDate: string;
}) {
  const { itemId, borrowerId, startDate, endDate } = input;
  if (!isISODate(startDate) || !isISODate(endDate) || endDate < startDate) {
    throw new BookingOperationError("Choose valid start and end dates.");
  }
  const today = new Date().toISOString().slice(0, 10);
  if (startDate < today) throw new BookingOperationError("The start date cannot be in the past.");

  const { data: item, error: itemError } = await supabaseAdmin
    .from("items")
    .select("id, owner_id, status, available_from, price_per_day_paise, deposit_paise")
    .eq("id", itemId)
    .maybeSingle();
  if (itemError) {
    const diagnostic = reportBookingQueryFailure("lib/booking-quote", "item lookup", itemError);
    throw new BookingOperationError("Could not load this item.", 500, [diagnostic]);
  }
  if (!item || item.status !== "active") throw new BookingOperationError("This item is not available for booking.", 404);
  if (item.owner_id === borrowerId) throw new BookingOperationError("You cannot book your own item.", 403);
  if (item.available_from && startDate < item.available_from) {
    throw new BookingOperationError(`This item is available from ${item.available_from}.`, 409);
  }

  const [blocksResult, bookingsResult, config] = await Promise.all([
    supabaseAdmin.from("availability_blocks").select("id").eq("item_id", itemId)
      .lte("start_date", endDate).gte("end_date", startDate),
    supabaseAdmin.from("bookings").select("id").eq("item_id", itemId)
      .in("status", ["requested", "confirmed", "handed_over"])
      .lte("start_date", endDate).gte("end_date", startDate),
    getBookingConfig(),
  ]);
  const failures: unknown[] = [];
  if (blocksResult.error) failures.push(reportBookingQueryFailure("lib/booking-quote", "availability_blocks overlap", blocksResult.error));
  if (bookingsResult.error) failures.push(reportBookingQueryFailure("lib/booking-quote", "bookings overlap", bookingsResult.error));
  if (failures.length) throw new BookingOperationError("Could not verify item availability.", 500, failures);
  if (blocksResult.data?.length || bookingsResult.data?.length) {
    throw new BookingOperationError("These dates are no longer available.", 409);
  }

  const days = getRentalDays(startDate, endDate);
  const quote = calculateQuote({
    pricePerDayPaise: item.price_per_day_paise,
    days,
    depositPaise: item.deposit_paise,
    renterFeePct: config.renterFeePct,
    lenderCommissionPct: config.lenderCommissionPct,
  });
  return { item, days, quote, config };
}
