import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ia = readFileSync("src/routes/_authenticated/ia.tsx", "utf8");
const privacidade = readFileSync("src/routes/_authenticated/minha-privacidade.tsx", "utf8");

describe("consentimento da Ella", () => {
  it("mostra a foto da Ella, sem ícone de robô, na tela antes de conversar", () => {
    expect(ia).toContain("Antes de conversar com a Ella");
    expect(ia).toContain('alt="Ella Ribeiro"');
    expect(ia).not.toContain('<Bot className="h-10 w-10');
  });

  it("não expõe modelo/provedor, mas mantém que a Ella é IA", () => {
    for (const tela of [ia, privacidade]) {
      expect(tela).not.toMatch(/NVIDIA|gateway de IA|Lovable|OpenAI/);
    }
    expect(ia).toContain("inteligência artificial");
    expect(ia).toContain("não substitui");
  });
});
