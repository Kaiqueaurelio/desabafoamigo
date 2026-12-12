import { withPendingDatabaseTypes } from "./pending-database-types";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { queueEnqueueSchema, queueIdSchema } from "@/lib/server-input-schemas";
import { assertVolunteerOrAdminAal2 } from "./assertAal2";
import { writeAudit } from "./audit-log.server";

export const enqueueMe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => queueEnqueueSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { urgency, preferredLang } = data;
    // Idempotent: reuse my live waiting entry instead of cancelling/recreating
    // (which lost place and could duplicate notifications).
    await supabase.rpc("my_queue_position"); // expires stale entries first
    const { data: existingRows, error: existingError } = await supabase
      .from("queue")
      .select("id")
      .eq("user_id", userId)
      .eq("status", "waiting")
      .order("created_at", { ascending: false })
      .limit(1);
    if (existingError) throw existingError;
    const existing = existingRows?.[0];
    if (existing) {
      const { error: updateError } = await supabase
        .from("queue")
        .update({ topic: data.topic, urgency, preferred_lang: preferredLang })
        .eq("id", existing.id)
        .eq("user_id", userId)
        .eq("status", "waiting");
      if (updateError) throw updateError;
      await withPendingDatabaseTypes(supabase).rpc("touch_my_queue", { _queue_id: existing.id });
      return { queueId: existing.id, reused: true };
    }
    const { data: row, error } = await supabase
      .from("queue")
      .insert({
        user_id: userId,
        topic: data.topic,
        status: "waiting",
        urgency,
        preferred_lang: preferredLang,
      })
      .select("id")
      .single();
    if (error) throw error;

    // Notifica voluntários aprovados sobre nova pessoa na fila (best-effort, não bloqueia)
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { sendPushToUsers } = await import("@/lib/push.server");
      const urgencyLabel =
        urgency === "high"
          ? "🔴 Urgência alta"
          : urgency === "medium"
            ? "🟡 Urgência média"
            : "🟢 Fila aberta";
      const { data: available } =
        await withPendingDatabaseTypes(supabaseAdmin).rpc("available_volunteer_ids");
      await sendPushToUsers(
        supabaseAdmin,
        (available ?? []).map((v) => v.user_id),
        {
          title: "Alguém precisa de escuta 💙",
          body: `${urgencyLabel} — nova pessoa aguardando na fila.`,
          url: "/pro/fila",
          tag: "queue-new",
          icon: "/icon-192.png",
        },
        {
          // Fan-out limitado: no máximo 20 voluntários por entrada na
          // fila e cooldown por voluntário (urgência alta avisa antes).
          maxRecipients: 20,
          cooldownBucket: "push-queue-new",
          cooldownSeconds: urgency === "high" ? 60 : 300,
        },
      );
    } catch (e) {
      console.warn("[push] queue notify failed", e);
    }

    return { queueId: row.id, reused: false };
  });

export const volunteerAvailability = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } =
      await withPendingDatabaseTypes(supabaseAdmin).rpc("available_volunteer_ids");
    if (error) throw new Error("Não foi possível confirmar a disponibilidade agora.");
    return { available: data?.length ?? 0, checkedAt: new Date().toISOString() };
  });

export const cancelMyQueue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => queueIdSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows, error } = await supabase
      .from("queue")
      .update({ status: "cancelled" })
      .eq("id", data.queueId)
      .eq("user_id", userId)
      .eq("status", "waiting")
      .select("id");
    if (error) throw error;
    return { ok: true, cancelled: (rows?.length ?? 0) > 0 };
  });

// Volunteer picks up next person or a specific queue entry
export const matchQueueEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => queueIdSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // AAL2 server-side (antes era só uma checagem inline de claims aqui) +
    // papel voluntário/admin. O `claim_queue_entry` no banco também verifica
    // papel e, com o lote 5, `has_role` exige AAL2 — defesa em profundidade.
    await assertVolunteerOrAdminAal2(context);
    // Atomic claim + appointment + conversation creation. The database function
    // verifies the volunteer role and locks the waiting queue row in one transaction.
    const { data: matches, error: matchError } = await withPendingDatabaseTypes(supabase).rpc(
      "claim_queue_entry",
      {
        _queue_id: data.queueId,
      },
    );
    if (matchError) {
      console.warn("[queue] atomic match failed", matchError.message);
      throw new Error(matchError.message || "Não foi possível assumir esta conversa.");
    }
    const match = matches?.[0];
    if (!match?.appointment_id || !match.conversation_id) {
      throw new Error("A fila não retornou uma conversa válida. Atualize e tente novamente.");
    }
    const appointmentId = match.appointment_id;
    const conversationId = match.conversation_id;

    // Abertura de conversa auditada com o paciente como sujeito: ele vê o
    // evento na própria trilha de transparência. Falha de auditoria lança
    // erro (writeAudit nunca silencia) — a conversa já existe, mas o
    // voluntário fica sabendo que a auditoria falhou.
    await writeAudit({
      actorId: userId,
      action: "conversation.opened",
      targetType: "conversation",
      targetId: conversationId,
      subjectId: match.user_id,
      metadata: { appointment_id: appointmentId, queue_id: data.queueId },
    });

    // Notifica o solicitante que um voluntário aceitou (match) — best-effort
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { sendPushToUser } = await import("@/lib/push.server");
      await sendPushToUser(supabaseAdmin, match.user_id, {
        title: "Você tem um match! 💬",
        body: "Um(a) voluntário(a) está pronto(a) para conversar com você.",
        url: `/consulta/${appointmentId}`,
        tag: "match-ready",
        requireInteraction: true,
        icon: "/icon-192.png",
      });
    } catch (e) {
      console.warn("[push] match notify failed", e);
    }

    return { appointmentId, conversationId };
  });
