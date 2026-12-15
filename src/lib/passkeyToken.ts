// Passkeys estão desativadas. Tokens antigos não são aceitos nem mantidos
// no navegador; a autenticação continua com senha + código de 6 dígitos.
const SCOPES = ["admin", "pro", "user"] as const;
const TOKEN_KEY = (scope: string) => `passkey_token_${scope}`;

export function clearStoredPasskeyToken(scope: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(TOKEN_KEY(scope));
    sessionStorage.removeItem(TOKEN_KEY(scope));
  } catch {
    /* noop */
  }
}

export function clearAllStoredPasskeyTokens() {
  for (const scope of SCOPES) clearStoredPasskeyToken(scope);
}

export function getStoredPasskeyToken(scope: string): string | null {
  clearStoredPasskeyToken(scope);
  return null;
}

export function storePasskeyToken(scope: string, token: string) {
  void token;
  clearStoredPasskeyToken(scope);
}

export async function hasValidPasskeyToken(scope: "admin" | "pro" | "user"): Promise<boolean> {
  clearAllStoredPasskeyTokens();
  void scope;
  return false;
}
