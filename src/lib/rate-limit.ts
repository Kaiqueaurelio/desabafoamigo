type RateLimitOptions = {
  limit: number;
  anonymousLimit?: number;
  windowMs?: number;
};

type RateLimitIdentity = {
  userId: string;
  isAnonymous?: boolean;
  claims?: Record<string, unknown>;
};

const buckets = new Map<string, number[]>();
const MAX_TRACKED_KEYS = 10_000;

/**
 * Quota deslizante em memória do processo do servidor.
 * Não substitui um limitador distribuído, mas contém abuso e custo por usuário
 * em cada instância sem exigir nova infraestrutura.
 */
export function enforceRateLimit(
  identity: RateLimitIdentity,
  bucket: string,
  { limit, anonymousLimit, windowMs = 10 * 60_000 }: RateLimitOptions,
): void {
  const isAnonymous = identity.isAnonymous ?? identity.claims?.is_anonymous === true;
  const effectiveLimit = isAnonymous
    ? (anonymousLimit ?? Math.max(1, Math.floor(limit / 3)))
    : limit;
  const key = `${bucket}:${identity.userId}`;
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (buckets.get(key) ?? []).filter((timestamp) => timestamp > cutoff);

  if (recent.length >= effectiveLimit) {
    buckets.set(key, recent);
    throw new Error("Muitas solicitações agora. Aguarde alguns minutos e tente novamente.");
  }

  recent.push(now);
  buckets.set(key, recent);

  if (buckets.size > MAX_TRACKED_KEYS) {
    for (const [candidate, timestamps] of buckets) {
      if (timestamps.every((timestamp) => timestamp <= cutoff)) buckets.delete(candidate);
      if (buckets.size <= MAX_TRACKED_KEYS) break;
    }
  }
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}
