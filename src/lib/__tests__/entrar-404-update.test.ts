import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync("src/" + p, "utf8");
describe("entrar legado, 404 e atualizar", () => {
  it("redirect intencao", () => {
    const s = read("routes/entrar.tsx");
    expect(s).toContain('"/ia"');
    expect(s).toContain('"/conversar"');
    expect(s).toContain("guest: true");
  });
  it("botao sempre", () => {
    expect(read("routes/_authenticated/configuracoes.tsx")).toContain("UpdateAppButton");
    expect(read("components/AppShell.tsx")).toContain("UpdateAppButton");
    expect(read("lib/pwa-register.ts")).toContain("forceUpdateApp");
  });
  it("404 acolhedora", () => {
    const s = read("routes/__root.tsx");
    expect(s).toContain("Essa página mudou de lugar");
    expect(s).toContain("Voltar ao início");
  });
});
