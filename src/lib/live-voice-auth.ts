type LiveVoiceTicketPayload = {
  sub: string;
  exp: number;
  nonce: string;
};

export const LIVE_VOICE_TICKET_TTL_MS = 90_000;
const TICKET_TTL_MS = LIVE_VOICE_TICKET_TTL_MS;
const encoder = new TextEncoder();

function toBase64Url(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function signingKey(secret: string): Promise<CryptoKey> {
  const normalized = secret.trim();
  if (!normalized) throw new Error("Live voice signing is not configured");
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(normalized),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/** Short-lived, voice-only authorization. It never contains a Supabase session token. */
export type IssuedLiveVoiceTicket = {
  ticket: string;
  nonce: string;
  expiresAt: number;
};

/**
 * Emite o ticket e expõe o nonce para o chamador registrá-lo no banco
 * (live_voice_tickets): o relay consome o nonce uma única vez, então o
 * ticket não pode ser reutilizado dentro do TTL.
 */
export async function issueLiveVoiceTicket(
  userId: string,
  secret: string,
  now = Date.now(),
): Promise<IssuedLiveVoiceTicket> {
  const nonce = crypto.randomUUID();
  const ticket = await createLiveVoiceTicket(userId, secret, now, nonce);
  return { ticket, nonce, expiresAt: now + TICKET_TTL_MS };
}

export async function createLiveVoiceTicket(
  userId: string,
  secret: string,
  now = Date.now(),
  nonce: string = crypto.randomUUID(),
): Promise<string> {
  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(userId)) {
    throw new Error("Invalid live voice user");
  }
  const payload: LiveVoiceTicketPayload = {
    sub: userId,
    exp: now + TICKET_TTL_MS,
    nonce,
  };
  const encodedPayload = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign(
    "HMAC",
    await signingKey(secret),
    encoder.encode(encodedPayload),
  );
  return `${encodedPayload}.${toBase64Url(new Uint8Array(signature))}`;
}

export type VerifiedLiveVoiceTicket = { userId: string; nonce: string };

export async function verifyLiveVoiceTicketPayload(
  ticket: string,
  secret: string,
  now = Date.now(),
): Promise<VerifiedLiveVoiceTicket | null> {
  try {
    if (!ticket || ticket.length > 2048 || !secret.trim()) return null;
    const [encodedPayload, encodedSignature, extra] = ticket.split(".");
    if (!encodedPayload || !encodedSignature || extra) return null;
    const valid = await crypto.subtle.verify(
      "HMAC",
      await signingKey(secret),
      fromBase64Url(encodedSignature),
      encoder.encode(encodedPayload),
    );
    if (!valid) return null;
    const payload = JSON.parse(
      new TextDecoder().decode(fromBase64Url(encodedPayload)),
    ) as Partial<LiveVoiceTicketPayload>;
    if (
      typeof payload.sub !== "string" ||
      !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(payload.sub) ||
      typeof payload.exp !== "number" ||
      !Number.isFinite(payload.exp) ||
      payload.exp <= now ||
      payload.exp > now + TICKET_TTL_MS + 1000 ||
      typeof payload.nonce !== "string" ||
      !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(payload.nonce)
    ) {
      return null;
    }
    return { userId: payload.sub, nonce: payload.nonce };
  } catch {
    return null;
  }
}

export async function verifyLiveVoiceTicket(
  ticket: string,
  secret: string,
  now = Date.now(),
): Promise<string | null> {
  const verified = await verifyLiveVoiceTicketPayload(ticket, secret, now);
  return verified?.userId ?? null;
}
