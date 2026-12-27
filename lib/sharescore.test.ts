import { describe, expect, it } from "vitest";
import { calculateShareScore } from "./sharescore";

describe("calculateShareScore", () => {
  it("returns 50 for a new user", () => {
    expect(calculateShareScore({ loans: [] })).toEqual({ score: 50, eligibleLoans: 0 });
  });

  it("diminishes repeated-counterparty weight", () => {
    const first = calculateShareScore({ loans: [
      { counterpartUserId: "a", rating: 5, damage: 0, late: 0 },
    ] });
    const repeated = calculateShareScore({ loans: [
      { counterpartUserId: "a", rating: 5, damage: 0, late: 0 },
      { counterpartUserId: "a", rating: 5, damage: 0, late: 0 },
    ] });
    expect(repeated.eligibleLoans).toBe(2);
    expect(repeated.score).toBeGreaterThan(first.score);
  });

  it("applies damage and lateness penalties", () => {
    const clean = calculateShareScore({ loans: [
      { counterpartUserId: "a", rating: 5, damage: 0, late: 0 },
    ] });
    const penalized = calculateShareScore({ loans: [
      { counterpartUserId: "a", rating: 5, damage: 1, late: 1 },
    ] });
    expect(penalized.score).toBeLessThan(clean.score);
  });

  it("clamps the score between 0 and 100", () => {
    const worst = calculateShareScore({ loans: [
      { counterpartUserId: "a", rating: 1, damage: 1, late: 1 },
    ] });
    expect(worst.score).toBeGreaterThanOrEqual(0);
    expect(worst.score).toBeLessThanOrEqual(100);
  });
});
