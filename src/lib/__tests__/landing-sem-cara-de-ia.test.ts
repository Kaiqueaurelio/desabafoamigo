import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const landing = readFileSync("src/routes/index.tsx", "utf8");
const styles = readFileSync("src/styles.css", "utf8");

describe("landing sem cara de IA (sinais do Reel)", () => {
  it("sem gradiente roxo/azul", () => {
    expect(landing).not.toMatch(/gradient/);
    expect(styles).not.toMatch(/linear-gradient\([^)]*(purple|violet|#7c3aed|#403060)/i);
  });
  it("sem emoji em títulos e sem pilulinha acima do título", () => {
    expect(landing).not.toMatch(/<h[12][^>]*>[^<]*[\u{1F300}-\u{1FAFF}]/u);
    expect(landing).not.toContain("eyebrow");
  });
  it("três caminhos com formatos variados, não três cartões iguais", () => {
    expect(landing).toContain("md:grid-cols-5");
    expect(landing).toContain("md:col-span-3");
  });
  it("aviso de IA no card roxo da Ella usa texto claro legível", () => {
    // Card da Ella é bg-primary (roxo): o detalhe/aviso não pode usar
    // text-muted-foreground (escuro no claro), senão some no fundo.
    expect(landing).toContain('i === 0 ? "border-primary-foreground/50 text-primary-foreground"');
    expect(landing).not.toMatch(
      /border-l-2 border-border pl-3 text-xs leading-relaxed text-muted-foreground/,
    );
  });
  it("títulos concretos do Desabafo, não genéricos", () => {
    expect(landing).toContain("Desabafe por mensagem, com apelido");
    expect(landing).toContain("Com quem você quer falar agora?");
    expect(landing).not.toContain("Sua voz merece ser ouvida.</h1>");
  });
});
