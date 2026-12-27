export type ShareScoreLoan = {
  counterpartUserId: string;
  rating: number;
  damage: 0 | 1;
  late: 0 | 1;
};

export type ShareScoreInput = {
  loans: ShareScoreLoan[];
};

export function calculateShareScore(input: ShareScoreInput): { score: number; eligibleLoans: number } {
  if (input.loans.length === 0) return { score: 50, eligibleLoans: 0 };

  const seen = new Map<string, number>();
  let evidence = 0;
  let weightedEvidence = 0;

  for (const loan of input.loans) {
    const previous = seen.get(loan.counterpartUserId) ?? 0;
    const weight = 1 / (1 + previous);
    const rating = Math.min(5, Math.max(1, loan.rating));
    const ratingNormalized = (rating - 1) / 4;
    const value = ratingNormalized - 0.5 * loan.damage - 0.2 * loan.late;
    evidence += weight;
    weightedEvidence += weight * value;
    seen.set(loan.counterpartUserId, previous + 1);
  }

  if (evidence <= 0) return { score: 50, eligibleLoans: 0 };
  const raw = Math.min(1, Math.max(0, weightedEvidence / evidence));
  const confidence = evidence / (evidence + 5);
  const score = 100 * (0.5 * (1 - confidence) + raw * confidence);
  return { score: Math.round(score * 100) / 100, eligibleLoans: input.loans.length };
}

export async function recomputeShareScore(userId: string): Promise<{ score: number; eligibleLoans: number }> {
  const { supabaseAdmin } = await import("./supabase/admin");
  const [bookingsResult, recordsResult, ratingsResult, claimsResult] = await Promise.all([
    supabaseAdmin
      .from("bookings")
      .select("id, borrower_id, lender_id, end_date, status, created_at")
      .or(`borrower_id.eq.${userId},lender_id.eq.${userId}`)
      .eq("status", "completed"),
    supabaseAdmin
      .from("condition_records")
      .select("id, booking_id, stage, created_at, condition_photos(id)")
      .in("stage", ["checkout", "return"]),
    supabaseAdmin
      .from("ratings")
      .select("booking_id, rater_id, ratee_id, stars")
      .eq("ratee_id", userId),
    supabaseAdmin
      .from("damage_claims")
      .select("booking_id, status")
      .in("status", ["approved_full", "approved_partial"]),
  ]);

  if (bookingsResult.error) throw new Error(`Could not load eligible bookings: ${bookingsResult.error.message}`);
  if (recordsResult.error) throw new Error(`Could not load condition records: ${recordsResult.error.message}`);
  if (ratingsResult.error) throw new Error(`Could not load ratings: ${ratingsResult.error.message}`);
  if (claimsResult.error) throw new Error(`Could not load damage claims: ${claimsResult.error.message}`);

  const recordsByBooking = new Map<string, Array<{ stage: string; condition_photos: Array<{ id: string }> }>>();
  for (const record of recordsResult.data ?? []) {
    const item = record as unknown as { stage: string; booking_id: string; condition_photos: Array<{ id: string }> };
    const rows = recordsByBooking.get(item.booking_id) ?? [];
    rows.push(item);
    recordsByBooking.set(item.booking_id, rows);
  }

  const ratingByBooking = new Map(
    (ratingsResult.data ?? []).map((rating) => [rating.booking_id, rating.stars]),
  );
  const claimedBookings = new Set((claimsResult.data ?? []).map((claim) => claim.booking_id));

  const loans: Array<ShareScoreLoan & { occurredAt: string }> = [];
  for (const booking of bookingsResult.data ?? []) {
    const records = recordsByBooking.get(booking.id) ?? [];
    const checkout = records.some((record) => record.stage === "checkout" && record.condition_photos.length > 0);
    const returned = records.some((record) => record.stage === "return" && record.condition_photos.length > 0);
    if (!checkout || !returned) continue;

    const targetIsBorrower = booking.borrower_id === userId;
    const counterpartUserId = targetIsBorrower ? booking.lender_id : booking.borrower_id;
    const rating = ratingByBooking.get(booking.id);
    if (!rating) continue;

    const returnRecord = records.find((record) => record.stage === "return");
    const returnCreatedAt = (returnRecord as unknown as { created_at?: string } | undefined)?.created_at;
    const late = targetIsBorrower && returnCreatedAt && returnCreatedAt.slice(0, 10) > booking.end_date ? 1 : 0;
    loans.push({
      counterpartUserId,
      rating,
      damage: targetIsBorrower && claimedBookings.has(booking.id) ? 1 : 0,
      late,
      occurredAt: booking.created_at,
    });
  }

  loans.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const result = calculateShareScore({ loans });

  const { error: updateError } = await supabaseAdmin
    .from("users")
    .update({ sharescore: result.score, eligible_loans: result.eligibleLoans })
    .eq("id", userId);
  if (updateError) throw new Error(`Could not update ShareScore: ${updateError.message}`);

  return result;
}
