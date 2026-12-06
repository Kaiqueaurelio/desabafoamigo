import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, withSecurityHeaders } from "../security-headers";

describe("security headers", () => {
  it("builds a CSP without unsafe script execution", () => {
    const csp = buildContentSecurityPolicy("test-nonce");
    expect(csp).toContain("script-src 'self' 'nonce-test-nonce'");
    expect(csp).toContain("script-src-attr 'none'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("stamps server-rendered scripts with the response nonce", async () => {
    const response = await withSecurityHeaders(
      new Request("https://desabafoamigo.lovable.app/"),
      new Response('<!doctype html><script>window.a=1</script><script src="/app.js"></script>', {
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
    );
    const csp = response.headers.get("content-security-policy") ?? "";
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    const html = await response.text();

    expect(nonce).toBeTruthy();
    expect(html).toContain(`<script nonce="${nonce}">window.a=1</script>`);
    expect(html).toContain(`<script nonce="${nonce}" src="/app.js"></script>`);
    expect(response.headers.get("strict-transport-security")).toContain("max-age=31536000");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("does not rewrite non-HTML bodies", async () => {
    const response = await withSecurityHeaders(
      new Request("http://localhost/api/example"),
      new Response('{"ok":true}', { headers: { "content-type": "application/json" } }),
    );

    expect(await response.text()).toBe('{"ok":true}');
    expect(response.headers.get("strict-transport-security")).toBeNull();
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });
});
