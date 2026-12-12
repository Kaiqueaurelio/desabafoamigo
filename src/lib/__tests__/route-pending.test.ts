import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const src = readFileSync("src/components/RoutePending.tsx", "utf8");

describe("tela de carregamento acolhedora", () => {
  it("mostra logo e foto circular da Ella, sem spinner solto", () => {
    expect(src).toContain("<Logo");
    expect(src).toContain("ellaAvatarUrl");
    expect(src).toContain("rounded-full object-cover");
    expect(src).not.toContain("Loader2");
  });

  it("frase concreta em vez de Carregando vago", () => {
    expect(src).toContain("preparando seu espaço para desabafar com apelido, sem pressa");
    expect(src).not.toContain(">Carregando…<");
  });

  it("esqueleto com forma do conteúdo real, sem blocos vazios enormes", () => {
    expect(src).toContain("surface-card");
    expect(src).not.toContain("h-36");
    expect(src).not.toContain("h-24");
  });

  it("acessível: status anunciado e esqueleto decorativo", () => {
    expect(src).toContain('role="status"');
    expect(src).toContain('aria-live="polite"');
    expect(src).toContain("aria-hidden");
  });
});
