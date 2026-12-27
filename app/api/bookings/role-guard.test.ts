import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  getUserRole: vi.fn(),
  calculateBookingQuote: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerClient: vi.fn(async () => ({ auth: { getUser: mocks.getUser } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: {} }));
vi.mock("@/lib/roles", () => ({
  canBorrow: (role: string | null) => role === "borrower" || role === "both",
  getUserRole: mocks.getUserRole,
}));
vi.mock("@/lib/booking-quote", () => ({
  BookingOperationError: class BookingOperationError extends Error {
    constructor(message: string, readonly status: number, readonly diagnostics: unknown[] = []) {
      super(message);
    }
  },
  calculateBookingQuote: mocks.calculateBookingQuote,
}));
vi.mock("@/lib/payment-mode", () => ({ getPaymentMode: vi.fn() }));
vi.mock("@/lib/razorpay-test", () => ({ getRazorpayTestCredentials: vi.fn() }));

import { POST } from "./route";

function request() {
  return new Request("http://localhost/api/bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ itemId: "item-1", startDate: "2027-01-01", endDate: "2027-01-01" }),
  });
}

describe("POST /api/bookings role and ownership guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: { id: "borrower-1" } }, error: null });
    mocks.getUserRole.mockResolvedValue("lender");
    mocks.calculateBookingQuote.mockRejectedValue(new Error("not called"));
  });

  it("rejects booking creation for a lender with 403", async () => {
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(mocks.calculateBookingQuote).not.toHaveBeenCalled();
  });

  it("rejects booking one's own item", async () => {
    mocks.getUserRole.mockResolvedValue("borrower");
    const { BookingOperationError } = await import("@/lib/booking-quote");
    mocks.calculateBookingQuote.mockRejectedValue(new BookingOperationError("You cannot book your own item.", 403));

    const response = await POST(request());
    const result = await response.json() as { error: string };

    expect(response.status).toBe(403);
    expect(result.error).toBe("You cannot book your own item.");
  });
});
