import { describe, expect, it } from "vitest";
import {
  passkeyAuthOptionsSchema,
  passkeyTokenSchema,
  queueEnqueueSchema,
  queueIdSchema,
} from "@/lib/server-input-schemas";

describe("server input schemas", () => {
  it("normalizes a valid queue request and applies defaults", () => {
    expect(queueEnqueueSchema.parse({ topic: "  preciso conversar  " })).toEqual({
      topic: "preciso conversar",
      urgency: "low",
      preferredLang: "pt-BR",
    });
  });

  it("rejects extra fields and invalid queue values", () => {
    expect(() =>
      queueEnqueueSchema.parse({ topic: "oi", urgency: "urgent", admin: true }),
    ).toThrow();
    expect(() => queueIdSchema.parse({ queueId: "not-a-uuid" })).toThrow();
  });

  it("rejects invalid passkey scope, email and oversized token", () => {
    expect(() => passkeyAuthOptionsSchema.parse({ email: "invalid", scope: "root" })).toThrow();
    expect(() => passkeyTokenSchema.parse({ token: "x".repeat(4097) })).toThrow();
  });
});
