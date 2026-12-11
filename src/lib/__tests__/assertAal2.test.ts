import { describe, expect, it, vi } from "vitest";
import { assertAal2, assertAdminAal2, assertVolunteerOrAdminAal2 } from "../assertAal2";

function fakeSupabase(roleResults: Record<string, boolean>, onRpc?: () => void) {
  return {
    rpc: vi.fn(async (_fn: string, args: { _role: string }) => {
      onRpc?.();
      return { data: roleResults[args._role] ?? false, error: null };
    }),
  } as never;
}

describe("assertAal2", () => {
  it("aceita sessão com aal2", () => {
    expect(() => assertAal2({ claims: { aal: "aal2" } })).not.toThrow();
  });

  it("rejeita sessão só com senha (aal1)", () => {
    expect(() => assertAal2({ claims: { aal: "aal1" } })).toThrow(/segundo fator/);
  });

  it("rejeita claims sem aal", () => {
    expect(() => assertAal2({ claims: {} })).toThrow(/segundo fator/);
    expect(() => assertAal2({})).toThrow(/segundo fator/);
  });
});

describe("assertAdminAal2", () => {
  it("aceita admin em aal2", async () => {
    await expect(
      assertAdminAal2({
        supabase: fakeSupabase({ admin: true }),
        userId: "u1",
        claims: { aal: "aal2" },
      }),
    ).resolves.toBeUndefined();
  });

  it("rejeita admin em aal1 antes mesmo de checar o papel", async () => {
    const rpc = vi.fn();
    await expect(
      assertAdminAal2({
        supabase: { rpc } as never,
        userId: "u1",
        claims: { aal: "aal1" },
      }),
    ).rejects.toThrow(/segundo fator/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejeita não-admin em aal2", async () => {
    await expect(
      assertAdminAal2({
        supabase: fakeSupabase({ admin: false }),
        userId: "u1",
        claims: { aal: "aal2" },
      }),
    ).rejects.toThrow(/administradores/);
  });

  it("propaga erro da checagem de papel", async () => {
    const supabase = {
      rpc: vi.fn(async () => ({ data: null, error: { message: "db down" } })),
    } as never;
    await expect(
      assertAdminAal2({ supabase, userId: "u1", claims: { aal: "aal2" } }),
    ).rejects.toThrow(/validar a permissão/);
  });
});

describe("assertVolunteerOrAdminAal2", () => {
  it("aceita voluntário em aal2 e indica que não é admin", async () => {
    await expect(
      assertVolunteerOrAdminAal2({
        supabase: fakeSupabase({ admin: false, volunteer: true }),
        userId: "u1",
        claims: { aal: "aal2" },
      }),
    ).resolves.toEqual({ isAdmin: false });
  });

  it("rejeita usuário sem papel em aal2", async () => {
    await expect(
      assertVolunteerOrAdminAal2({
        supabase: fakeSupabase({}),
        userId: "u1",
        claims: { aal: "aal2" },
      }),
    ).rejects.toThrow(/voluntários e administradores/);
  });

  it("rejeita voluntário em aal1", async () => {
    await expect(
      assertVolunteerOrAdminAal2({
        supabase: fakeSupabase({ volunteer: true }),
        userId: "u1",
        claims: { aal: "aal1" },
      }),
    ).rejects.toThrow(/segundo fator/);
  });
});
