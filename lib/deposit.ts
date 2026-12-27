import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { reportBookingQueryFailure } from "@/app/api/bookings/_errors";
import type { Database } from "@/lib/types";
import { BookingOperationError } from "@/lib/booking-quote";

export type DepositEntryType = "hold" | "refund" | "deduct";

type DepositRow = {
  id: string;
  booking_id: string;
  entry_type: DepositEntryType;
  amount_paise: number;
  created_at: string;
  note: string | null;
};
type DepositDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Tables"> & {
    Tables: Database["public"]["Tables"] & {
      deposit_ledger: {
        Row: DepositRow;
        Insert: Omit<DepositRow, "id" | "created_at"> & Partial<Pick<DepositRow, "id" | "created_at">>;
        Update: Partial<DepositRow>;
        Relationships: [];
      };
    };
  };
};
const depositClient = supabaseAdmin as unknown as SupabaseClient<DepositDatabase>;

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const value = error as { code?: unknown; diagnostics?: unknown };
  if (value.code === "23505") return true;
  return Array.isArray(value.diagnostics) && value.diagnostics.some(isUniqueViolation);
}

async function getBookingDeposit(bookingId: string) {
  const { data, error } = await depositClient
    .from("bookings")
    .select("id, deposit_paise, deposit_ref")
    .eq("id", bookingId)
    .single();
  if (error) {
    const diagnostic = reportBookingQueryFailure("lib/deposit", "bookings deposit lookup", error);
    throw new BookingOperationError("Could not load the booking deposit.", 500, [diagnostic]);
  }
  return data;
}

async function getLedgerEntries(bookingId: string) {
  const { data, error } = await depositClient
    .from("deposit_ledger")
    .select("id, entry_type, amount_paise")
    .eq("booking_id", bookingId)
    .order("created_at");
  if (error) {
    const diagnostic = reportBookingQueryFailure("lib/deposit", "deposit_ledger lookup", error);
    throw new BookingOperationError("Could not load the deposit ledger.", 500, [diagnostic]);
  }
  return data ?? [];
}

async function addLedgerEntry(
  bookingId: string,
  entryType: DepositEntryType,
  amountPaise: number,
  note: string,
) {
  const { data, error } = await depositClient
    .from("deposit_ledger")
    .insert({ booking_id: bookingId, entry_type: entryType, amount_paise: amountPaise, note })
    .select("id")
    .single();
  if (error) {
    const diagnostic = reportBookingQueryFailure("lib/deposit", `deposit_ledger ${entryType} insert`, error);
    throw new BookingOperationError(`Could not record the deposit ${entryType}.`, 500, [diagnostic]);
  }
  return data.id;
}

export async function holdDeposit(bookingId: string): Promise<string | null> {
  const booking = await getBookingDeposit(bookingId);
  if (booking.deposit_paise === 0) return null;

  const entries = await getLedgerEntries(bookingId);
  const existingHold = entries.find((entry) => entry.entry_type === "hold");
  if (existingHold) return existingHold.id;

  let id: string;
  try {
    id = await addLedgerEntry(bookingId, "hold", booking.deposit_paise, "Simulated refundable deposit hold");
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const concurrentEntries = await getLedgerEntries(bookingId);
    const concurrentHold = concurrentEntries.find((entry) => entry.entry_type === "hold");
    if (!concurrentHold) throw error;
    return concurrentHold.id;
  }
  const { error } = await supabaseAdmin.from("bookings").update({ deposit_ref: id }).eq("id", bookingId);
  if (error) {
    const diagnostic = reportBookingQueryFailure("lib/deposit", "bookings deposit_ref update", error);
    throw new BookingOperationError("The deposit was recorded, but the booking reference could not be updated.", 500, [diagnostic]);
  }
  return id;
}

export async function refundDeposit(bookingId: string): Promise<number> {
  const booking = await getBookingDeposit(bookingId);
  const entries = await getLedgerEntries(bookingId);
  const held = entries.filter((entry) => entry.entry_type === "hold").reduce((sum, entry) => sum + entry.amount_paise, 0);
  const alreadyRefunded = entries.filter((entry) => entry.entry_type === "refund").reduce((sum, entry) => sum + entry.amount_paise, 0);
  const deducted = entries.filter((entry) => entry.entry_type === "deduct").reduce((sum, entry) => sum + entry.amount_paise, 0);
  const refundable = Math.min(booking.deposit_paise, held) - alreadyRefunded - deducted;
  if (refundable <= 0) return 0;
  await addLedgerEntry(bookingId, "refund", refundable, "Full deposit refund");
  return refundable;
}

export async function deductFromDeposit(bookingId: string, amountPaise: number): Promise<number> {
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    throw new RangeError("amountPaise must be a positive integer number of paise");
  }
  const entries = await getLedgerEntries(bookingId);
  const held = entries.filter((entry) => entry.entry_type === "hold").reduce((sum, entry) => sum + entry.amount_paise, 0);
  const alreadyRefunded = entries.filter((entry) => entry.entry_type === "refund").reduce((sum, entry) => sum + entry.amount_paise, 0);
  const alreadyDeducted = entries.filter((entry) => entry.entry_type === "deduct").reduce((sum, entry) => sum + entry.amount_paise, 0);
  const available = held - alreadyRefunded - alreadyDeducted;
  if (amountPaise > available) throw new RangeError("The deduction exceeds the remaining held deposit.");
  await addLedgerEntry(bookingId, "deduct", amountPaise, "Deposit deduction");
  return amountPaise;
}
