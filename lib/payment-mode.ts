export type PaymentMode = "mock" | "razorpay";

export function getPaymentMode(): PaymentMode {
  const configuredMode = process.env.PAYMENT_MODE?.trim();
  if (configuredMode === "mock" || configuredMode === "razorpay") return configuredMode;
  if (configuredMode) throw new Error('PAYMENT_MODE must be either "mock" or "razorpay".');

  const hasRazorpayCredentials = Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim(),
  );
  return hasRazorpayCredentials ? "razorpay" : "mock";
}
