import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const server = readFileSync("src/lib/passkeys.functions.ts", "utf8");
const client = readFileSync("src/lib/passkeyToken.ts", "utf8");

describe("token antigo de passkey desativada", () => {
  it("servidor não aceita nem assina tokens", () => {
    expect(server).toContain("return { valid: false as const }");
    expect(server).not.toContain("signToken");
    expect(server).not.toContain("verifyToken");
    expect(server).not.toContain("PASSKEY_TOKEN_SECRET");
  });

  it("cliente limpa tokens guardados e não reutiliza", () => {
    expect(client).toContain("clearAllStoredPasskeyTokens");
    expect(client).toContain("localStorage.removeItem");
    expect(client).toContain("sessionStorage.removeItem");
    expect(client).not.toContain("localStorage.setItem");
    expect(client).not.toContain("passkeyTokenValid");
  });
});
