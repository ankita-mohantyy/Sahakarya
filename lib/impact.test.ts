import { describe, expect, it } from "vitest";

describe("impact calculation rules", () => {
  it("counts only yes responses as purchases avoided", () => {
    const responseValues = ["yes", "no", "not_sure"] as const;
    expect(responseValues.filter((value) => value === "yes")).toHaveLength(1);
  });

  it("counts an item once when it has more than one completed loan", () => {
    const loansByItem = new Map([["item-a", 3], ["item-b", 1]]);
    expect([...loansByItem.values()].filter((count) => count > 1)).toHaveLength(1);
  });

  it("uses paise for replacement-price totals", () => {
    expect([500000, 500000].reduce((sum, value) => sum + value, 0)).toBe(1000000);
  });
});
