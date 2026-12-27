import { describe, expect, it, vi } from "vitest";
import { canBorrow, canLend, getUserRole, isAdmin, isUserRole } from "@/lib/roles";

function roleClient(data: unknown, error: { message: string } | null = null) {
  const maybeSingle = vi.fn().mockResolvedValue({ data, error });
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  return {
    from: vi.fn().mockReturnValue({ select }),
  } as never;
}

describe("role helpers", () => {
  it("recognizes only the three supported signup roles", () => {
    expect(isUserRole("borrower")).toBe(true);
    expect(isUserRole("lender")).toBe(true);
    expect(isUserRole("both")).toBe(true);
    expect(isUserRole("admin")).toBe(false);
  });

  it("allows borrowing and lending only for the matching roles", () => {
    expect(canBorrow("borrower")).toBe(true);
    expect(canBorrow("lender")).toBe(false);
    expect(canLend("lender")).toBe(true);
    expect(canLend("borrower")).toBe(false);
    expect(canBorrow("both")).toBe(true);
    expect(canLend("both")).toBe(true);
  });

  it("loads the role from the users row, not auth metadata", async () => {
    const client = roleClient({ role: "lender" });
    await expect(getUserRole("user-1", client)).resolves.toBe("lender");
    await expect(getUserRole("user-1", roleClient({ role: "admin" }))).resolves.toBeNull();
  });

  it("checks admin and suspension flags from the users row", async () => {
    await expect(isAdmin({ id: "admin-1" }, roleClient({ is_admin: true, is_suspended: false }))).resolves.toBe(true);
    await expect(isAdmin({ id: "suspended-1" }, roleClient({ is_admin: true, is_suspended: true }))).resolves.toBe(false);
    await expect(isAdmin(null, roleClient(null))).resolves.toBe(false);
  });

  it("surfaces profile lookup errors", async () => {
    await expect(getUserRole("user-1", roleClient(null, { message: "denied" }))).rejects.toThrow("denied");
  });
});
