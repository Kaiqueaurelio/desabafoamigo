import { describe, expect, it } from "vitest";
import { applyTheme } from "@/lib/theme";
import { applyA11yPrefs } from "@/lib/a11y";

describe("tema e acessibilidade", () => {
  it("aplica e remove a classe dark no elemento raiz", () => {
    applyTheme("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    applyTheme("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("aplica as classes de acessibilidade escolhidas", () => {
    applyA11yPrefs({
      highContrast: true,
      dyslexia: true,
      largeText: true,
      reduceMotion: true,
    });
    expect(document.documentElement.className).toContain("a11y-hc");
    expect(document.documentElement.className).toContain("a11y-dyslexia");
    expect(document.documentElement.className).toContain("a11y-large");
    expect(document.documentElement.className).toContain("a11y-reduce-motion");
  });
});
