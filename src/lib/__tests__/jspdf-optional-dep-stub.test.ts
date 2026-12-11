import { describe, expect, it } from "vitest";
import stub from "../jspdf-optional-dep-stub";

describe("jspdf optional dep stub", () => {
  it("falha de forma explícita se HTML/SVG do jsPDF for usado", () => {
    expect(() => stub()).toThrow(/indisponível/);
    expect(() => stub.sanitize()).toThrow(/indisponível/);
    expect(() => stub.fromString()).toThrow(/indisponível/);
  });
});
