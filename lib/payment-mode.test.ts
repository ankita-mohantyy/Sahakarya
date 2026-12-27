import { afterEach, describe, expect, it, vi } from "vitest";
import { getPaymentMode } from "./payment-mode";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getPaymentMode", () => {
  it("uses the explicitly configured mock mode", () => {
    vi.stubEnv("PAYMENT_MODE", "mock");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_id");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "test_secret");

    expect(getPaymentMode()).toBe("mock");
  });

  it("uses the explicitly configured Razorpay mode", () => {
    vi.stubEnv("PAYMENT_MODE", "razorpay");

    expect(getPaymentMode()).toBe("razorpay");
  });

  it("defaults to Razorpay only when both credentials are present", () => {
    vi.stubEnv("PAYMENT_MODE", "");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_id");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "test_secret");
    expect(getPaymentMode()).toBe("razorpay");

    vi.stubEnv("RAZORPAY_KEY_SECRET", "");
    expect(getPaymentMode()).toBe("mock");
  });

  it("rejects an unsupported explicit mode", () => {
    vi.stubEnv("PAYMENT_MODE", "live");

    expect(() => getPaymentMode()).toThrow('PAYMENT_MODE must be either "mock" or "razorpay".');
  });
});
