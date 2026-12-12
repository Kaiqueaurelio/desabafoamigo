import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const src = readFileSync("src/routes/auth.tsx", "utf8");
describe("login simples (reel)", () => {
  it("convidado primeiro, e-mail expande, sem abas nem caixa decorativa", () => {
    expect(src.indexOf("Entrar como convidado")).toBeLessThan(src.indexOf("Continuar com e-mail"));
    expect(src).toContain("aria-expanded={showForm}");
    expect(src).not.toContain("ShieldCheck");
    expect(src).not.toContain("signInWithOAuth");
  });
  it("logo do app, ultimo metodo local e privacidade embaixo", () => {
    expect(src).toContain("<Logo size={112}");
    expect(src).not.toContain("ellaAvatarUrl");
    expect(src).toContain("Usado da última vez");
    expect(src).toContain("desabafo:auth:last-method");
    expect(src.indexOf("Política de Privacidade")).toBeGreaterThan(
      src.indexOf("Continuar com e-mail"),
    );
  });
  it("recuperacao, cadastro e voluntario acessiveis", () => {
    expect(src).toContain("Esqueci minha senha");
    expect(src).toContain("criar conta");
    expect(src).toContain("/pro/cadastro");
  });
});
