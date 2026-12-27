import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPaymentMode: vi.fn(),
  getUser: vi.fn(),
  bookingLookup: vi.fn(),
  auditLookup: vi.fn(),
  auditInsert: vi.fn(),
  finalizeSuccessfulPayment: vi.fn(),
}));

vi.mock("@/lib/payment-mode", () => ({
  getPaymentMode: mocks.getPaymentMode,
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerClient: vi.fn(async () => ({
    auth: { getUser: mocks.getUser },
  })),
}));

vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: {
    from(table: string) {
      const lookup = table === "bookings" ? mocks.bookingLookup : mocks.auditLookup;
      const query = {
        eq: vi.fn(),
        limit: vi.fn(),
        maybeSingle: lookup,
      };
      query.eq.mockReturnValue(query);
      query.limit.mockReturnValue(query);
      return {
        select: vi.fn(() => query),
        insert: mocks.auditInsert,
      };
    },
  },
}));

vi.mock("@/lib/payment-finalize", () => ({
  finalizeSuccessfulPayment: mocks.finalizeSuccessfulPayment,
}));

vi.mock("@/lib/booking-quote", () => ({
  BookingOperationError: class BookingOperationError extends Error {
    constructor(message: string, readonly status: number, readonly diagnostics: unknown[]) {
      super(message);
    }
  },
}));

import { POST } from "./route";

function request(body: Record<string, unknown> = { bookingId: "booking-1", outcome: "success" }) {
  return new Request("http://localhost/api/payments/mock", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/payments/mock guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPaymentMode.mockReturnValue("mock");
    mocks.getUser.mockResolvedValue({ data: { user: { id: "borrower-1" } }, error: null });
    mocks.bookingLookup.mockResolvedValue({
      data: {
        id: "booking-1",
        item_id: "item-1",
        borrower_id: "borrower-1",
        start_date: "2027-01-01",
        end_date: "2027-01-01",
        days: 1,
        rental_paise: 7500,
        renter_fee_paise: 800,
        deposit_paise: 20000,
        status: "requested",
        payment_ref: "mock_order_1",
        deposit_ref: null,
      },
      error: null,
    });
    mocks.auditLookup.mockResolvedValue({ data: null, error: null });
    mocks.auditInsert.mockResolvedValue({ error: null });
    mocks.finalizeSuccessfulPayment.mockResolvedValue({ bookingId: "booking-1", status: "confirmed" });
  });

  it("rejects a user who is not the booking borrower", async () => {
    mocks.bookingLookup.mockResolvedValue({
      data: { borrower_id: "different-user" },
      error: null,
    });

    const response = await POST(request());

    expect(response.status).toBe(403);
    expect(mocks.finalizeSuccessfulPayment).not.toHaveBeenCalled();
  });

  it("rejects a booking with a successful-payment audit record", async () => {
    mocks.auditLookup.mockResolvedValue({ data: { id: "payment-audit" }, error: null });

    const response = await POST(request());

    expect(response.status).toBe(409);
    expect(mocks.finalizeSuccessfulPayment).not.toHaveBeenCalled();
  });

  it("returns 404 when mock payment mode is disabled", async () => {
    mocks.getPaymentMode.mockReturnValue("razorpay");

    const response = await POST(request());

    expect(response.status).toBe(404);
    expect(mocks.getUser).not.toHaveBeenCalled();
    expect(mocks.bookingLookup).not.toHaveBeenCalled();
  });

  it("uses the stored booking total and finalizes a successful demo payment", async () => {
    const response = await POST(request({ bookingId: "booking-1", outcome: "success", amountPaise: 1 }));
    const result = await response.json() as { amountPaise: number; success: boolean };

    expect(response.status).toBe(200);
    expect(result).toMatchObject({ success: true, amountPaise: 8300 });
    expect(mocks.finalizeSuccessfulPayment).toHaveBeenCalledWith(
      "mock_order_1",
      "mock_payment_booking-1",
      "borrower-1",
    );
  });

  it("records a failed demo attempt without finalizing or changing booking status", async () => {
    const response = await POST(request({ bookingId: "booking-1", outcome: "failure" }));
    const result = await response.json() as { success: boolean; message: string; amountPaise: number };

    expect(response.status).toBe(200);
    expect(result).toMatchObject({
      success: false,
      message: "Demo payment failed. Your booking remains requested.",
      amountPaise: 8300,
    });
    expect(mocks.auditInsert).toHaveBeenCalledWith(expect.objectContaining({
      action: "mock_payment_failed",
      payload: expect.objectContaining({ amount_paise: 8300 }),
    }));
    expect(mocks.finalizeSuccessfulPayment).not.toHaveBeenCalled();
  });
});
