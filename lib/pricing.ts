export type QuoteInput = {
  pricePerDayPaise: number;
  days: number;
  depositPaise: number;
  renterFeePct?: number;
  lenderCommissionPct?: number;
};

export type Quote = {
  rentalPaise: number;
  renterFeePaise: number;
  renterTotalPaise: number;
  lenderCommissionPaise: number;
  lenderEarningsPaise: number;
  platformRevenuePaise: number;
  depositPaise: number;
};

const defaultRenterFeePct = 10;
const defaultLenderCommissionPct = 10;

function assertIntegerPaise(value: number, name: string, allowZero: boolean): void {
  if (!Number.isSafeInteger(value) || value < (allowZero ? 0 : 1)) {
    throw new RangeError(`${name} must be a ${allowZero ? "non-negative" : "positive"} integer number of paise`);
  }
}

function toBasisPoints(percent: number, name: string): number {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new RangeError(`${name} must be between 0 and 100`);
  }
  const basisPoints = Math.round(percent * 100);
  if (!Number.isSafeInteger(basisPoints) || Math.abs(percent - basisPoints / 100) > 1e-8) {
    throw new RangeError(`${name} must have at most two decimal places`);
  }
  return basisPoints;
}

function feeRoundedToNearestRupee(rentalPaise: number, percentBasisPoints: number): number {
  const numerator = rentalPaise * percentBasisPoints;
  if (!Number.isSafeInteger(numerator)) throw new RangeError("Fee calculation exceeds the safe integer range");
  return Math.floor((numerator + 500_000) / 1_000_000) * 100;
}

export function calculateQuote({
  pricePerDayPaise,
  days,
  depositPaise,
  renterFeePct = defaultRenterFeePct,
  lenderCommissionPct = defaultLenderCommissionPct,
}: QuoteInput): Quote {
  assertIntegerPaise(pricePerDayPaise, "pricePerDayPaise", false);
  assertIntegerPaise(depositPaise, "depositPaise", true);
  if (!Number.isSafeInteger(days) || days < 1) {
    throw new RangeError("days must be a positive integer");
  }

  const rentalPaise = pricePerDayPaise * days;
  assertIntegerPaise(rentalPaise, "rentalPaise", false);
  const renterFeePaise = feeRoundedToNearestRupee(
    rentalPaise,
    toBasisPoints(renterFeePct, "renterFeePct"),
  );
  const lenderCommissionPaise = feeRoundedToNearestRupee(
    rentalPaise,
    toBasisPoints(lenderCommissionPct, "lenderCommissionPct"),
  );
  const renterTotalPaise = rentalPaise + renterFeePaise;
  const lenderEarningsPaise = rentalPaise - lenderCommissionPaise;
  const platformRevenuePaise = renterFeePaise + lenderCommissionPaise;

  for (const [name, value] of Object.entries({
    renterTotalPaise,
    lenderEarningsPaise,
    platformRevenuePaise,
  })) {
    assertIntegerPaise(value, name, true);
  }

  return {
    rentalPaise,
    renterFeePaise,
    renterTotalPaise,
    lenderCommissionPaise,
    lenderEarningsPaise,
    platformRevenuePaise,
    depositPaise,
  };
}
