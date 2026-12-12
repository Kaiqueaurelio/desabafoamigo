import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { categoryForMoment } from "@/lib/cozy";
const read = (p: string) => readFileSync(p, "utf8");
describe("melhorias reais", () => {
  it("momentos mapeiam categorias reais", () => {
    expect(categoryForMoment("dormir")).toBe("sono");
    expect(categoryForMoment("ansiedade")).toBe("autoajuda");
    expect(categoryForMoment("x")).toBeNull();
  });
  it("fila honesta sem promessa 24h", () => {
    const s = read("src/routes/_authenticated/conversar.tsx");
    expect(s).toContain("Nenhum voluntário disponível neste momento");
    expect(s).not.toContain("24h");
  });
  it("primeira conversa direta", () => {
    expect(read("src/routes/index.tsx")).toContain('next: "/ia"');
  });
  it("impacto define números", () => {
    expect(read("src/routes/impacto.tsx")).toContain("Definições:");
  });
});
