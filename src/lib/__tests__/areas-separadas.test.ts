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
  it("admin é ambiente próprio, sem menu do usuário", () => {
    const admin = read("components/AdminSidebar.tsx");
    expect(admin).not.toContain('label: "Meu espaço"');
    expect(admin).toContain("Ambiente administrativo");
    expect(admin).toContain("Você está em: Administração");
    expect(admin).toContain("Sair da Administração");
    // nenhum item do espaço do usuário dentro do menu admin
    for (const item of ["/diario", "/conversar", "/apoio", "/ia"]) {
      expect(admin).not.toContain(`to: "${item}"`);
    }
  });
  it("menu do usuário comum não tem itens de admin/voluntário", () => {
    const shell = read("components/AppShell.tsx");
    expect(shell).toContain("Trocar de área");
    expect(shell).toContain("Você está em:");
    // sem grupos misturados no menu: só a porta explícita do seletor
    expect(shell).not.toContain('NavGroup title="Administração"');
    expect(shell).not.toContain('MobileNavGroup title="Administração"');
    expect(shell).not.toContain('NavGroup title="Voluntário(a)"');
    expect(shell).toContain("Entrar na Administração");
  });
  it("PWA avisa e atualiza ao clicar, checando foco e período", () => {
    const pwa = read("components/PwaUpdatePrompt.tsx");
    expect(pwa).toContain('"Atualizar"');
    expect(pwa).toContain("15 * 60_000");
    expect(pwa).toContain('addEventListener("focus"');
    expect(pwa).toContain("texto não salvo pode ser perdido");
  });
});
