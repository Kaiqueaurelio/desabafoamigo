/**
 * Sessão persistente: a pessoa fica logada até sair manualmente.
 *
 * O cliente Supabase já usa persistSession + autoRefreshToken em
 * localStorage, mas isso sozinho não basta no PWA/celular:
 * - o auto-refresh só roda com o app aberto; ao reabrir depois de horas,
 *   o access token já expirou e a renovação pode falhar por rede instável;
 * - se essa falha virasse "sem sessão", o guard criava um convidado novo
 *   por cima da conta real (deslogando a pessoa na prática).
 *
 * Aqui a gente renova proativamente (abertura, foco, volta da internet e
 * periodicamente), pede armazenamento persistente ao navegador e NUNCA
 * chama signOut por falha de renovação — sair continua sendo só manual
 * (secureSignOut) ou revogação no servidor.
 */

export const SESSION_REFRESH_WINDOW_MS = 10 * 60_000;
export const SESSION_KEEPER_INTERVAL_MS = 5 * 60_000;

type StoredSessionInfo = { exists: boolean; isAnonymous: boolean };

function parseStoredSession(raw: string | null): StoredSessionInfo {
  if (!raw) return { exists: false, isAnonymous: false };
  try {
    const parsed = JSON.parse(raw) as {
      refresh_token?: unknown;
      user?: { is_anonymous?: unknown } | null;
      currentSession?: { refresh_token?: unknown; user?: { is_anonymous?: unknown } | null };
    };
    const session = parsed.currentSession ?? parsed;
    if (typeof session.refresh_token !== "string" || !session.refresh_token) {
      return { exists: false, isAnonymous: false };
    }
    return { exists: true, isAnonymous: session.user?.is_anonymous === true };
  } catch {
    return { exists: false, isAnonymous: false };
  }
}

/** Há uma sessão (conta real ou convidado) guardada neste aparelho? */
export function storedSessionInfo(
  storage: Pick<Storage, "length" | "key" | "getItem"> | null | undefined,
): StoredSessionInfo {
  if (!storage) return { exists: false, isAnonymous: false };
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) {
        const info = parseStoredSession(storage.getItem(key));
        if (info.exists) return info;
      }
    }
  } catch {
    /* armazenamento indisponível: trata como sem sessão guardada */
  }
  return { exists: false, isAnonymous: false };
}

export function shouldRefreshSession(
  expiresAtSeconds: number | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!expiresAtSeconds) return true;
  return expiresAtSeconds * 1000 - nowMs <= SESSION_REFRESH_WINDOW_MS;
}

type SessionLike = { expires_at?: number | null; user?: unknown } | null;

export type SessionAuthClient = {
  getSession: () => Promise<{ data: { session: SessionLike }; error: unknown }>;
  refreshSession: () => Promise<{ data: { session: SessionLike }; error: unknown }>;
};

/**
 * Garante a sessão guardada renovada. Falha de rede/servidor NÃO desloga:
 * devolve null e a próxima tentativa (foco/online/intervalo) renova.
 */
export async function ensurePersistentSession(
  auth: SessionAuthClient,
  storage: Pick<Storage, "length" | "key" | "getItem"> | null | undefined,
  nowMs: number = Date.now(),
): Promise<SessionLike> {
  let session: SessionLike = null;
  try {
    const result = await auth.getSession();
    session = result.data.session;
  } catch {
    session = null;
  }
  if (session && !shouldRefreshSession(session.expires_at, nowMs)) return session;
  // Sem sessão legível mas com refresh token guardado: tenta renovar em vez
  // de considerar a pessoa deslogada.
  if (!session && !storedSessionInfo(storage).exists) return null;
  try {
    const refreshed = await auth.refreshSession();
    if (refreshed.data.session) return refreshed.data.session;
  } catch {
    /* mantém a sessão guardada; nunca signOut aqui */
  }
  return session;
}

export function installSessionKeeper(auth: SessionAuthClient): () => void {
  if (typeof window === "undefined") return () => {};
  let stopped = false;
  let running = false;
  const run = () => {
    if (stopped || running) return;
    running = true;
    void ensurePersistentSession(auth, window.localStorage)
      .catch(() => undefined)
      .finally(() => {
        running = false;
      });
  };
  // Pede ao navegador para não apagar o armazenamento do PWA por pressão
  // de espaço (principalmente iOS). Se negar, a sessão segue normal.
  try {
    void navigator.storage?.persist?.().catch(() => undefined);
  } catch {
    /* noop */
  }
  run();
  const onVisible = () => {
    if (document.visibilityState === "visible") run();
  };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", run);
  window.addEventListener("online", run);
  const timer = window.setInterval(run, SESSION_KEEPER_INTERVAL_MS);
  return () => {
    stopped = true;
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", run);
    window.removeEventListener("online", run);
    window.clearInterval(timer);
  };
}
