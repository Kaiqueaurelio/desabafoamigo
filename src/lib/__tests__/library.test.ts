import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AUDIO_CATEGORIES,
  audioCategoryLabel,
  LIBRARY_FILE_LIMITS,
  validateLibraryFile,
} from "../library";

describe("categorias de áudio da biblioteca", () => {
  it("inclui Autoajuda com valor interno estável e rótulo amigável", () => {
    expect(AUDIO_CATEGORIES).toContainEqual({ id: "autoajuda", label: "Autoajuda" });
    expect(audioCategoryLabel("autoajuda")).toBe("Autoajuda");
    expect(new Set(AUDIO_CATEGORIES.map((c) => c.id)).size).toBe(AUDIO_CATEGORIES.length);
  });

  it("mantém Autoajuda na catalogação automática do servidor", () => {
    const source = readFileSync(
      join(process.cwd(), "src/lib/libraryAutofill.functions.ts"),
      "utf8",
    );
    expect(source).toContain(
      'const AUDIO_CATS = ["asmr", "meditacao", "autoajuda", "natureza", "sono", "respiracao"];',
    );
  });
});

describe("validateLibraryFile", () => {
  it("aceita áudio e imagem dentro dos limites", () => {
    expect(() =>
      validateLibraryFile({ size: LIBRARY_FILE_LIMITS.audio, type: "audio/mpeg" }, "audio"),
    ).not.toThrow();
    expect(() =>
      validateLibraryFile({ size: LIBRARY_FILE_LIMITS.image, type: "image/png" }, "image"),
    ).not.toThrow();
  });

  it("rejeita imagem acima de 5 MB", () => {
    expect(() =>
      validateLibraryFile({ size: LIBRARY_FILE_LIMITS.image + 1, type: "image/png" }, "image"),
    ).toThrow("limite para imagem é 5 MB");
  });

  it("rejeita formato incompatível com o tipo escolhido", () => {
    expect(() => validateLibraryFile({ size: 10, type: "image/png" }, "audio")).toThrow(
      "Formato de áudio não suportado",
    );
  });
});
