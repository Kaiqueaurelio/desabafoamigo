import { beforeEach, describe, expect, it } from "vitest";
import {
  enqueueMoodEntry,
  readPendingMoodEntries,
  removePendingMoodEntry,
} from "@/lib/offlineMoodQueue";

describe("fila offline do diário", () => {
  beforeEach(() => localStorage.clear());

  it("guarda o registro no aparelho separado por usuário", () => {
    const entry = enqueueMoodEntry({ userId: "user-1", mood: 4, note: "  dia melhor  " });

    expect(entry.note).toBe("dia melhor");
    expect(readPendingMoodEntries("user-1")).toEqual([entry]);
    expect(readPendingMoodEntries("user-2")).toEqual([]);
  });

  it("remove somente o registro sincronizado ou apagado", () => {
    const first = enqueueMoodEntry({ userId: "user-1", mood: 3 });
    const second = enqueueMoodEntry({ userId: "user-1", mood: 5 });

    removePendingMoodEntry("user-1", first.id);

    expect(readPendingMoodEntries("user-1")).toEqual([second]);
  });

  it("ignora dados locais inválidos", () => {
    localStorage.setItem(
      "desabafo:offline-mood-queue:user-1",
      JSON.stringify([{ id: "x", user_id: "outro", mood: 9 }]),
    );

    expect(readPendingMoodEntries("user-1")).toEqual([]);
  });
});
