import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("Central de Apoio — áudios publicados", () => {
  it("busca todos os áudios publicados na mesma ordem do Relaxar", () => {
    const source = readFileSync(join(process.cwd(), "src/routes/_authenticated/apoio.tsx"), "utf8");
    const audioQuery = source.match(
      /\.from\("library_audios"\)([\s\S]*?)\.from\("library_phrases"\)/,
    )?.[1];

    expect(audioQuery).toContain('.eq("published", true)');
    expect(audioQuery).toContain('.order("sort_order")');
    expect(audioQuery).toContain('.order("created_at", { ascending: false })');
    expect(audioQuery).not.toContain(".limit(");
  });

  it("mostra o rótulo da categoria, incluindo Autoajuda, em vez do valor interno", () => {
    const source = readFileSync(join(process.cwd(), "src/routes/_authenticated/apoio.tsx"), "utf8");
    expect(source).toContain("audioCategoryLabel(a.category)");
    expect(source).not.toContain("{a.category}");
  });
});
