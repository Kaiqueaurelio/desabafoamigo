import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { withPendingDatabaseTypes } from "./pending-database-types";

// ---------- TRAINING ----------

const submitQuizSchema = z.object({
  moduleId: z.string().uuid(),
  answers: z.array(z.number().int().min(0)).min(1).max(20),
});

export const submitQuiz = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => submitQuizSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await withPendingDatabaseTypes(supabase).rpc(
      "submit_volunteer_training_quiz",
      { _module_id: data.moduleId, _answers: data.answers },
    );
    if (error) throw new Error(error.message);
    const row = rows?.[0];
    if (!row) throw new Error("Não foi possível corrigir o quiz.");
    return { score: row.score, passed: row.passed, minScore: row.min_score };
  });

// ---------- FOLLOW-UP ----------

const replyFollowUpSchema = z.object({
  followUpId: z.string().uuid(),
  status: z.enum(["replied", "skipped"]),
  note: z.string().trim().max(500).optional(),
});

export const respondFollowUp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => replyFollowUpSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("conversation_follow_ups")
      .update({
        reply_status: data.status,
        reply_note: data.note ?? null,
      })
      .eq("id", data.followUpId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- CONVERSATION ACCESS LOG ----------

const accessLogSchema = z.object({
  conversationId: z.string().uuid(),
});

export const logConversationAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => accessLogSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.rpc("log_conversation_access", {
      _conversation_id: data.conversationId,
    });
    if (error) {
      // Auditoria quebrada vira erro visível, nunca silêncio: antes o erro
      // era só console.warn e a abertura de conversa sumia da trilha.
      console.error("[audit] log_conversation_access failed:", error.message);
      throw new Error("Falha ao registrar o acesso à conversa.");
    }
    return { ok: true };
  });
