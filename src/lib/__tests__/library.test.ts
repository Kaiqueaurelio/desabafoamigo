import { describe, expect, it } from "vitest";
import { LIBRARY_FILE_LIMITS, validateLibraryFile } from "../library";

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
