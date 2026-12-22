export function formatRs(paise: number): string {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError("Amount must be an integer number of paise");
  }

  return `Rs. ${(paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
