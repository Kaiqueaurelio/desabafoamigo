import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync("src/" + p, "utf8");

describe("áreas separadas e nada simulado", () => {
  it("landing não tem conversa simulada", () => {
    expect(existsSync("src/components/ChatDemo.tsx")).toBe(false);
    const landing = read("routes/index.tsx");
    expect(landing).not.toContain("ChatDemo");
    expect(landing).not.toContain("exemplo de conversa");
    expect(landing).toContain("Conversar com a Ella agora");
  });
  it("admin não mistura menu do usuário", () => {
    const admin = read("components/AdminSidebar.tsx");
    expect(admin).not.toContain('label: "Meu espaço"');
    expect(admin).toContain("Voltar ao meu espaço");
    expect(admin).toContain("Administração");
  });
  it("espaço do usuário tem seletor de área", () => {
    const shell = read("components/AppShell.tsx");
    expect(shell).toContain("Trocar de área");
    expect(shell).toContain("Você está em: Meu espaço");
  });
  it("PWA avisa e atualiza ao clicar, checando foco e período", () => {
    const pwa = read("components/PwaUpdatePrompt.tsx");
    expect(pwa).toContain('"Atualizar"');
    expect(pwa).toContain("15 * 60_000");
    expect(pwa).toContain('addEventListener("focus"');
    expect(pwa).toContain("texto não salvo pode ser perdido");
  });
});
