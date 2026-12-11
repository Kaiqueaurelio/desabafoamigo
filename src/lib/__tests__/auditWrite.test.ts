import { describe, expect, it, vi } from "vitest";

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { rpc: rpcMock },
}));

// audit.functions.ts puxa auth-middleware -> server-env -> "cloudflare:workers",
// que não existe no vitest; o mock evita carregar o módulo real.
vi.mock("@/lib/server-env", () => ({ getServerEnv: () => undefined }));

import { writeAudit } from "../audit-log.server";
import { toAuditItem } from "../audit.functions";

describe("writeAudit", () => {
  it("registra via log_audit_service com ator e sujeito", async () => {
    rpcMock.mockResolvedValueOnce({ error: null });
    await writeAudit({
      actorId: "actor-1",
      action: "crisis.raise",
      targetType: "conversation",
      targetId: "conv-1",
      subjectId: "patient-1",
      metadata: { severity: "high" },
    });
    expect(rpcMock).toHaveBeenCalledWith("log_audit_service", {
      _actor_id: "actor-1",
      _action: "crisis.raise",
      _target_type: "conversation",
      _target_id: "conv-1",
      _subject_id: "patient-1",
      _metadata: { severity: "high" },
    });
  });

  it("nunca silencia falha de auditoria: lança erro", async () => {
    rpcMock.mockResolvedValueOnce({ error: { message: "permission denied" } });
    await expect(writeAudit({ actorId: "actor-1", action: "push.test.sent" })).rejects.toThrow(
      /Falha ao registrar auditoria/,
    );
  });
});

describe("toAuditItem (transparência)", () => {
  const base = {
    id: "a1",
    action: "conversation.opened",
    created_at: "2026-12-11T00:00:00Z",
    actor_id: "vol-1",
    target_id: "conv-1",
    subject_id: "patient-1",
  };

  it("marca actor quando o usuário fez a ação", () => {
    expect(toAuditItem(base, "vol-1").role).toBe("actor");
  });

  it("marca target quando o usuário é o sujeito (paciente)", () => {
    expect(toAuditItem(base, "patient-1").role).toBe("target");
  });

  it("marca target quando o usuário é o alvo direto", () => {
    expect(toAuditItem({ ...base, subject_id: null }, "conv-1").role).toBe("target");
  });
});
