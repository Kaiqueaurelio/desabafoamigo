import { describe, expect, it } from "vitest";
import { avatarUrl } from "@/lib/avatar";

describe("avatarUrl", () => {
  it("returns a deterministic local SVG without exposing the seed in a URL", () => {
    const first = avatarUrl("Doce Brisa 147", 96);
    const second = avatarUrl("Doce Brisa 147", 96);

    expect(first).toBe(second);
    expect(first.startsWith("data:image/svg+xml")).toBe(true);
    expect(first).not.toContain("Doce");
    expect(first).not.toContain("Brisa");
  });

  it("uses a welcoming heart instead of initials", () => {
    const avatar = decodeURIComponent(avatarUrl("Doce Brisa 147", 128));
    // Nada de iniciais ("DB") nem texto no avatar.
    expect(avatar).not.toContain("<text");
    expect(avatar).not.toContain(">DB<");
    // Coração acolhedor nas cores do logo.
    expect(avatar).toContain("<path");
    expect(avatar).toContain('aria-label="Desabafo Amigo"');
  });

  it("clamps the requested size and never embeds raw seed markup", () => {
    const avatar = decodeURIComponent(avatarUrl("<script>", 9999));
    expect(avatar).toContain('width="512"');
    expect(avatar).not.toContain("<script>");
  });
});
