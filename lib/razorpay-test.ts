import "server-only";

export function getRazorpayTestCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error("Missing Razorpay test credentials.");
  if (!keyId.startsWith("rzp_test_")) {
    throw new Error("Only Razorpay test-mode keys are allowed for this application.");
  }
  return { keyId, keySecret };
}
