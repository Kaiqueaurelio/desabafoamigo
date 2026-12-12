const HTML_CONTENT_TYPE = /\btext\/html\b/i;

function createNonce(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function buildContentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "form-action 'self'",
    // Microsoft Clarity (só carrega com consentimento e fora de rotas
    // sensíveis): tag em www.clarity.ms, biblioteca/coleta em subdomínios
    // de clarity.ms e c.bing.com.
    `script-src 'self' 'nonce-${nonce}' https://*.clarity.ms`,
    "script-src-attr 'none'",
    "style-src 'self'",
    // React/framer-motion set presentation through style attributes. Keeping
    // this exception scoped to attributes lets style elements stay nonce/hash-free
    // and prevents injected <style> blocks from applying.
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.lovable.app https://*.lovable.dev https://*.clarity.ms https://c.bing.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
}

function addNonceToScripts(html: string, nonce: string): string {
  return html.replace(/<script(?=[\s>])[^>]*>/gi, (tag) => {
    if (/\snonce\s*=/i.test(tag)) return tag;
    return tag.replace(/<script/i, `<script nonce="${nonce}"`);
  });
}

/**
 * Adds response security headers at the server boundary. HTML gets a fresh
 * CSP nonce and every server-rendered script tag is stamped with it, so the
 * policy does not need script 'unsafe-inline' or 'unsafe-eval'.
 */
export async function withSecurityHeaders(request: Request, response: Response): Promise<Response> {
  // Reconstructing a 101 response would drop the runtime WebSocket handle.
  if (response.status === 101) return response;

  const headers = new Headers(response.headers);
  const nonce = createNonce();

  headers.set("Content-Security-Policy", buildContentSecurityPolicy(nonce));
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(self), geolocation=(), payment=(), usb=()",
  );
  headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  headers.set("X-Permitted-Cross-Domain-Policies", "none");

  if (new URL(request.url).protocol === "https:") {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  const pathname = new URL(request.url).pathname;
  if (pathname === "/sw.js") {
    // O script do service worker nunca pode vir de cache HTTP/CDN: é ele que
    // decide a atualização do app inteiro.
    headers.set("Cache-Control", "no-store, max-age=0");
    headers.set("Service-Worker-Allowed", "/");
  }

  const contentType = headers.get("content-type") ?? "";
  if (!HTML_CONTENT_TYPE.test(contentType) || response.body === null) {
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  const html = addNonceToScripts(await response.text(), nonce);
  headers.delete("content-length");
  headers.delete("content-encoding");
  headers.delete("etag");
  // A nonce must not be reused from a shared cache. Private/no-store also
  // avoids retaining authenticated HTML in intermediary caches.
  headers.set("Cache-Control", "private, no-store");

  return new Response(html, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
