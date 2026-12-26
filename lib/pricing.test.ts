import { describe, expect, it } from "vitest";
import { calculateQuote } from "./pricing";

describe("calculateQuote", () => {
  it("calculates the three-day Rs 75 example and keeps the deposit separate", () => {
    const quote = calculateQuote({
      pricePerDayPaise: 7500,
      days: 3,
      depositPaise: 100000,
    });

    expect(quote).toEqual({
      rentalPaise: 22500,
      renterFeePaise: 2300,
      renterTotalPaise: 24800,
      lenderCommissionPaise: 2300,
      lenderEarningsPaise: 20200,
      platformRevenuePaise: 4600,
      depositPaise: 100000,
    });
  });

  it("uses configured percentages while rounding each fee to the nearest rupee", () => {
    const quote = calculateQuote({
      pricePerDayPaise: 7500,
      days: 3,
      depositPaise: 0,
      renterFeePct: 5,
      lenderCommissionPct: 15,
    });

    expect(quote.renterFeePaise).toBe(1100);
    expect(quote.lenderCommissionPaise).toBe(3400);
  });

  it("rejects fractional paise and invalid day counts", () => {
    expect(() => calculateQuote({ pricePerDayPaise: 7500.5, days: 3, depositPaise: 0 })).toThrow(RangeError);
    expect(() => calculateQuote({ pricePerDayPaise: 7500, days: 0, depositPaise: 0 })).toThrow(RangeError);
  });
});
