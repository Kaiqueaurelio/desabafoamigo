import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");

// Sinais de "cara de IA" além dos cinco do Reel, nas telas do usuário:
// robô no lugar da Ella, brilho decorativo (Sparkles), inglês visível
// e texto vago. Emoji só permanece onde é funcional (seletor de humor).
describe("app sem cara de IA", () => {
  it("fila usa a foto da Ella, não ícone de robô", () => {
    const conversar = read("src/routes/_authenticated/conversar.tsx");
    expect(conversar).toContain("ellaAvatarUrl");
    expect(conversar).not.toMatch(/<Bot[\s/>]/);
    const ia = read("src/routes/_authenticated/ia.tsx");
    expect(ia).not.toMatch(/\bBot\b/);
  });

  it("sem Sparkles decorativo nas telas do usuário", () => {
    for (const p of [
      "src/components/OnboardingTour.tsx",
      "src/components/TriageBot.tsx",
      "src/components/ReplySuggestions.tsx",
      "src/routes/auth.tsx",
      "src/routes/_authenticated/apoio.tsx",
      "src/routes/_authenticated/consulta.$id.tsx",
    ]) {
      expect(read(p), p).not.toContain("Sparkles");
    }
  });

  it("inglês visível trocado por português", () => {
    expect(read("src/components/VolunteerAvailability.tsx")).not.toContain('label: "Offline"');
    expect(read("src/routes/impacto.tsx")).not.toContain("check-ins");
    expect(read("src/routes/index.tsx")).not.toContain("Chat no seu tempo");
    expect(read("src/components/NpsPrompt.tsx")).not.toContain("pelo feedback");
  });

  it("textos concretos no Apoio, sem frase vaga", () => {
    const apoio = read("src/routes/_authenticated/apoio.tsx");
    expect(apoio).not.toContain("Acolhimento em palavras");
    expect(apoio).not.toContain("Pedir ajuda é força");
    expect(apoio).toContain("CVV 188 e outros telefones");
  });

  it("sem botão morto nem depoimento inventado na landing", () => {
    const landing = read("src/routes/index.tsx");
    expect(landing).not.toContain('href="#"');
    expect(landing.toLowerCase()).not.toContain("depoimento");
  });
});
