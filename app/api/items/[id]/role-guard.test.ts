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

import { PATCH } from "./route";

describe("PATCH /api/items/[id] role guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: { id: "borrower-1" } }, error: null });
    mocks.getUserRole.mockResolvedValue("borrower");
  });

  it("rejects listing edits for a borrower with 403", async () => {
    const response = await PATCH(
      new Request("http://localhost/api/items/item-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Updated item" }),
      }),
      { params: Promise.resolve({ id: "item-1" }) },
    );
    if (!response) throw new Error("The listing route returned no response.");
    const result = await response.json() as { error: string };

    expect(response.status).toBe(403);
    expect(result.error).toContain("Switch to lending");
  });
});
