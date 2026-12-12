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
  it("títulos concretos do Desabafo, não genéricos", () => {
    expect(landing).toContain("Desabafe por mensagem, com apelido");
    expect(landing).toContain("Com quem você quer falar agora?");
    expect(landing).not.toContain("Sua voz merece ser ouvida.</h1>");
  });
});
