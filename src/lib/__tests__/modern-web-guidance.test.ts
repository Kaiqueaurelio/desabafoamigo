import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("modern web guidance", () => {
  it("Enter nos chats é seguro para IME", () => {
    for (const path of [
      "src/components/TriageBot.tsx",
      "src/routes/_authenticated/consulta.$id.tsx",
      "src/routes/_authenticated/ia.tsx",
    ]) {
      expect(read(path)).toContain("!e.nativeEvent.isComposing");
    }
  });

  it("lembrar e-mail usa TextEncoder/TextDecoder, sem escape legado", () => {
    const auth = read("src/routes/auth.tsx");
    expect(auth).toContain("new TextEncoder()");
    expect(auth).toContain("new TextDecoder()");
    expect(auth).not.toContain("escape(atob");
    expect(auth).not.toContain("unescape(");
  });

  it("hero prioriza a foto da Ella e abaixo da dobra é lazy", () => {
    const index = read("src/routes/index.tsx");
    expect(index).toContain('fetchPriority="high"');
    expect(index).toContain('loading="lazy"');
  });

  it("busca e escala de texto seguem o guia", () => {
    expect(read("src/routes/_authenticated/relaxar.tsx")).toContain('enterKeyHint="search"');
    expect(read("src/styles.css")).toContain("text-size-adjust: 100%");
  });
});
