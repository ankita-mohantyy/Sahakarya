import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  isAdmin: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerClient: vi.fn(async () => ({ auth: { getUser: mocks.getUser } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: {} }));
vi.mock("@/lib/roles", () => ({ isAdmin: mocks.isAdmin }));

import { GET } from "./route";

describe("GET /api/admin/claims admin guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: { id: "borrower-1" } }, error: null });
    mocks.isAdmin.mockResolvedValue(false);
  });

  it("rejects a non-admin with 403", async () => {
    const response = await GET();
    const result = await response.json() as { error: string };
    expect(response.status).toBe(403);
    expect(result.error).toBe("Admin access required.");
  });
});
