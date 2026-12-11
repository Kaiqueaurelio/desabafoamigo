import { describe, expect, it } from "vitest";
import { avatarUrl } from "@/lib/avatar";

describe("avatarUrl", () => {
  it("returns a deterministic local SVG without exposing the seed in a URL", () => {
    const first = avatarUrl("Ella Ribeiro", 96);
    const second = avatarUrl("Ella Ribeiro", 96);

    expect(first).toBe(second);
    expect(first.startsWith("data:image/svg+xml")).toBe(true);
    expect(first).not.toContain("Ella");
    expect(decodeURIComponent(first)).toContain(">ER</text>");
    // Iniciais centradas, sem silhueta sobreposta quebrando o avatar.
    expect(decodeURIComponent(first)).toContain('dominant-baseline="central"');
    expect(decodeURIComponent(first)).not.toContain("<path");
    expect(decodeURIComponent(first)).not.toContain("<circle");
  });

  it("escapes initials and clamps the requested size", () => {
    const avatar = decodeURIComponent(avatarUrl("<script>", 9999));
    expect(avatar).toContain('width="512"');
    expect(avatar).not.toContain("<script>");
  });
});
