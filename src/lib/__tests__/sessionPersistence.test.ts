import { describe, expect, it, vi } from "vitest";
import {
  ensurePersistentSession,
  shouldRefreshSession,
  storedSessionInfo,
} from "@/lib/sessionPersistence";

function storageWith(value: string | null) {
  const map = new Map<string, string>();
  if (value) map.set("sb-projeto-auth-token", value);
  return {
    length: map.size,
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
  };
}

describe("sessão persistente — logado até sair manualmente", () => {
  it("reconhece conta real guardada e convidado guardado", () => {
    expect(
      storedSessionInfo(
        storageWith(JSON.stringify({ refresh_token: "r", user: { is_anonymous: false } })),
      ),
    ).toEqual({ exists: true, isAnonymous: false });
    expect(
      storedSessionInfo(
        storageWith(JSON.stringify({ refresh_token: "r", user: { is_anonymous: true } })),
      ),
    ).toEqual({ exists: true, isAnonymous: true });
    expect(storedSessionInfo(storageWith(null))).toEqual({ exists: false, isAnonymous: false });
    expect(storedSessionInfo(storageWith("lixo"))).toEqual({ exists: false, isAnonymous: false });
  });

  it("renova só perto do vencimento", () => {
    const now = 1_700_000_000_000;
    expect(shouldRefreshSession(now / 1000 + 3600, now)).toBe(false);
    expect(shouldRefreshSession(now / 1000 + 60, now)).toBe(true);
    expect(shouldRefreshSession(null, now)).toBe(true);
  });

  it("sessão vencida com refresh guardado é renovada, sem deslogar", async () => {
    const fresh = { expires_at: 9999999999, user: { id: "u1" } };
    const auth = {
      getSession: vi.fn(async () => ({ data: { session: null }, error: new Error("rede") })),
      refreshSession: vi.fn(async () => ({ data: { session: fresh }, error: null })),
    };
    const storage = storageWith(JSON.stringify({ refresh_token: "r", user: {} }));
    await expect(ensurePersistentSession(auth, storage)).resolves.toEqual(fresh);
    expect(auth.refreshSession).toHaveBeenCalledOnce();
  });

  it("falha de renovação não apaga nem desloga: devolve null para tentar depois", async () => {
    const auth = {
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      refreshSession: vi.fn(async () => {
        throw new Error("offline");
      }),
    };
    const storage = storageWith(JSON.stringify({ refresh_token: "r", user: {} }));
    await expect(ensurePersistentSession(auth, storage)).resolves.toBeNull();
  });

  it("sem sessão guardada não tenta renovar (visitante novo segue o fluxo normal)", async () => {
    const auth = {
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      refreshSession: vi.fn(async () => ({ data: { session: null }, error: null })),
    };
    await expect(ensurePersistentSession(auth, storageWith(null))).resolves.toBeNull();
    expect(auth.refreshSession).not.toHaveBeenCalled();
  });
});
