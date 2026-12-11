/**
 * Rate limit persistente/distribuído de IA e voz (lote 6).
 *
 * Antes era um Map em memória por instância: zerava a cada deploy, não
 * valia entre instâncias e uma conta anônima nova ganhava cota cheia.
 * Agora o consumo é atômico no Postgres (`consume_rate_limits`, migration
 * do lote 6) e cada chamada consome três cotas de uma vez — se qualquer
 * uma estourar, nenhuma é debitada:
 *   1. usuário (cota menor para anônimo);
 *   2. IP (só o hash vai ao banco) — conta anônima nova do mesmo IP não
 *      zera a cota;
 *   3. global do bucket — teto de custo total mesmo com muitos IPs/contas.
 * `cost` pondera operações caras (anexos, áudio longo, texto grande).
 *
 * Falha fechada: se o RPC não responder (ex.: migration ainda não
 * aplicada), a operação cara não acontece. Chamadores com contingência
 * segura própria (classificação de risco, triagem) tratam o erro e caem
 * para o fallback local/humano.
 */

export type RateLimitOptions = {
  limit: number;
  anonymousLimit?: number;
  /** Janela em segundos (padrão 600 = 10 min, como no limitador antigo). */
  windowSeconds?: number;
  /** Custo ponderado desta chamada (padrão 1). */
  cost?: number;
  /** Teto por IP na janela; padrão derivado da cota do usuário. */
  ipLimit?: number;
  /** Teto global do bucket na janela; padrão 20× a cota do usuário. */
  globalLimit?: number;
};

export type RateLimitIdentity = {
  userId: string;
  isAnonymous?: boolean;
  claims?: Record<string, unknown>;
};

export type RateLimitCheck = {
  bucket: string;
  subject: string;
  limit: number;
  window_seconds: number;
  cost: number;
};

export class RateLimitError extends Error {
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super("Muitas solicitações agora. Aguarde alguns minutos e tente novamente.");
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function effectiveUserLimit(
  identity: RateLimitIdentity,
  { limit, anonymousLimit }: RateLimitOptions,
): number {
  const isAnonymous = identity.isAnonymous ?? identity.claims?.is_anonymous === true;
  return isAnonymous ? (anonymousLimit ?? Math.max(1, Math.floor(limit / 3))) : limit;
}

/**
 * IP do cliente a partir dos headers da plataforma. Prefere headers que a
 * borda define (Cloudflare/Vercel) ao X-Forwarded-For, que o cliente pode
 * forjar quando não há proxy confiável na frente.
 */
export function clientIpFromHeaders(headers: Headers): string | null {
  const direct =
    headers.get("cf-connecting-ip") ??
    headers.get("x-vercel-forwarded-for") ??
    headers.get("x-real-ip");
  const candidate = (direct ?? headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim();
  if (!candidate || candidate.length > 64) return null;
  // IPv4 ou IPv6 simples; qualquer outra coisa é descartada (não vira cota).
  if (!/^[0-9a-fA-F.:]+$/.test(candidate)) return null;
  return candidate.toLowerCase();
}

async function hashSubject(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

export async function buildRateLimitChecks(
  identity: RateLimitIdentity,
  bucket: string,
  options: RateLimitOptions,
  ip: string | null,
): Promise<RateLimitCheck[]> {
  const windowSeconds = options.windowSeconds ?? 600;
  const cost = Math.max(1, Math.floor(options.cost ?? 1));
  const userLimit = Math.max(cost, effectiveUserLimit(identity, options));
  const isAnonymous = identity.isAnonymous ?? identity.claims?.is_anonymous === true;
  // IP: anônimo rotacionando contas fica preso a ~2 cotas de convidado;
  // autenticado em rede compartilhada (escola/clínica) tem folga maior.
  const ipLimit = Math.max(
    cost,
    options.ipLimit ?? (isAnonymous ? userLimit * 2 : options.limit * 3),
  );
  const globalLimit = Math.max(cost, options.globalLimit ?? options.limit * 20);
  const checks: RateLimitCheck[] = [
    {
      bucket,
      subject: `user:${identity.userId}`,
      limit: userLimit,
      window_seconds: windowSeconds,
      cost,
    },
  ];
  if (ip) {
    checks.push({
      bucket,
      subject: `ip:${await hashSubject(ip)}`,
      limit: ipLimit,
      window_seconds: windowSeconds,
      cost,
    });
  }
  checks.push({
    bucket,
    subject: "global",
    limit: globalLimit,
    window_seconds: windowSeconds,
    cost,
  });
  return checks;
}

/** Consome cotas arbitrárias (ex.: push de teste por admin + por alvo). */
export async function consumeRateLimitChecks(checks: RateLimitCheck[]): Promise<void> {
  const [{ supabaseAdmin }, { withPendingDatabaseTypes }] = await Promise.all([
    import("@/integrations/supabase/client.server"),
    import("./pending-database-types"),
  ]);
  const { data, error } = await withPendingDatabaseTypes(supabaseAdmin).rpc("consume_rate_limits", {
    _checks: checks as never,
  });
  if (error) {
    console.error("[rate-limit] consume_rate_limits failed:", error.message);
    throw new Error("Não foi possível validar o limite de uso agora. Tente novamente.");
  }
  const row = data?.[0];
  if (!row?.allowed) {
    throw new RateLimitError(row?.retry_after_seconds ?? 60);
  }
}

export async function enforceRateLimit(
  identity: RateLimitIdentity,
  bucket: string,
  options: RateLimitOptions,
): Promise<void> {
  let ip: string | null = null;
  try {
    const { getRequest } = await import("@tanstack/react-start/server");
    const request = getRequest();
    if (request?.headers) ip = clientIpFromHeaders(request.headers);
  } catch {
    // Fora de um request HTTP (ex.: job interno): valem usuário + global.
    ip = null;
  }
  await consumeRateLimitChecks(await buildRateLimitChecks(identity, bucket, options, ip));
}
