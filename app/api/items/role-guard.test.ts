import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  getUserRole: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerClient: vi.fn(async () => ({ auth: { getUser: mocks.getUser } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: {} }));
vi.mock("@/lib/roles", () => ({
  canLend: (role: string | null) => role === "lender" || role === "both",
  getUserRole: mocks.getUserRole,
}));

import { POST } from "./route";

describe("POST /api/items role guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: { id: "borrower-1" } }, error: null });
    mocks.getUserRole.mockResolvedValue("borrower");
  });

  it("rejects listing creation for a borrower with 403", async () => {
    const response = await POST(new Request("http://localhost/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category_id: "category-1",
        title: "Neighbour drill",
        description: "A useful drill",
        manufactured_on: null,
        purchase_year: 2020,
        condition_overall: "good",
        checklist: { works_fully: true },
        price_per_day_paise: 500,
        deposit_paise: 1000,
        pickup_area_id: "area-1",
        move_out_listing: false,
        available_from: null,
      }),
    }));
    const result = await response.json() as { error: string };

    expect(response.status).toBe(403);
    expect(result.error).toContain("Switch to lending");
  });
});
