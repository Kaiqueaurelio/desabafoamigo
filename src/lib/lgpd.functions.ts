import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { getServerEnv } from "@/lib/server-env";
import { writeAudit } from "./audit-log.server";

const createSchema = z.object({
  kind: z.enum(["export", "delete"]),
  format: z.enum(["json", "csv"]).optional(),
  // Visitante (anônimo) não tem senha: a posse da sessão + confirmação
  // digitada na interface são a prova. Conta permanente exige senha.
  password: z.string().optional(),
  confirm: z.string().optional(),
});

function toCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return "";
  const cols = Array.from(
    rows.reduce<Set<string>>((s, r) => {
      Object.keys(r).forEach((k) => s.add(k));
      return s;
    }, new Set()),
  );
  const esc = (v: unknown) => {
    if (v == null) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    const safe = typeof v === "string" && /^[\s]*[=+\-@]/.test(s) ? `\u0027${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

async function reauthenticate(email: string, password: string) {
  const { createClient } = await import("@supabase/supabase-js");
  const url = getServerEnv("SUPABASE_URL");
  const key = getServerEnv("SUPABASE_PUBLISHABLE_KEY") || getServerEnv("SUPABASE_ANON_KEY");
  if (!url || !key) throw new Error("Configuração do Supabase indisponível para reautenticação.");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  // Encerra a sessão criada só para conferir a senha.
  await client.auth.signOut().catch(() => undefined);
  return !error;
}

type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

type FilterQuery = {
  eq: (col: string, value: string) => FilterQuery;
  or: (filter: string) => FilterQuery;
  range: (
    from: number,
    to: number,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
};

/** Busca todas as linhas paginando; qualquer erro aborta (nada de export incompleto silencioso). */
async function fetchAll(
  admin: Admin,
  table: string,
  build: (q: FilterQuery) => FilterQuery,
): Promise<Array<Record<string, unknown>>> {
  const pageSize = 1000;
  const out: Array<Record<string, unknown>> = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await build(
      admin.from(table as never).select("*") as unknown as FilterQuery,
    ).range(from, from + pageSize - 1);
    if (error) throw new Error(`Falha ao exportar ${table}: ${error.message}`);
    const rows = (data ?? []) as Array<Record<string, unknown>>;
    out.push(...rows);
    if (rows.length < pageSize) return out;
  }
}

const eqUser = (col: string, userId: string) => (q: FilterQuery) => q.eq(col, userId);

async function collectExport(admin: Admin, userId: string, email: string | null) {
  const tables: Record<string, Array<Record<string, unknown>>> = {};
  const specs: Array<[string, (q: FilterQuery) => FilterQuery]> = [
    ["profiles", eqUser("user_id", userId)],
    ["mood_entries", eqUser("user_id", userId)],
    ["safety_plans", eqUser("user_id", userId)],
    ["conversations", (q) => q.or(`user_id.eq.${userId},volunteer_id.eq.${userId}`)],
    ["appointments", (q) => q.or(`patient_id.eq.${userId},professional_id.eq.${userId}`)],
    ["messages_sent", (q) => q.eq("sender_id", userId)],
    ["attachments_sent", (q) => q.eq("sender_id", userId)],
    ["message_reactions", eqUser("user_id", userId)],
    ["queue", eqUser("user_id", userId)],
    ["favorite_volunteers", eqUser("user_id", userId)],
    ["nps_responses", eqUser("user_id", userId)],
    ["user_summaries", eqUser("user_id", userId)],
    ["volunteers", eqUser("user_id", userId)],
    ["volunteer_training_progress", eqUser("user_id", userId)],
    ["user_roles", eqUser("user_id", userId)],
    ["reports_made", (q) => q.eq("reporter_id", userId)],
    ["crisis_escalations", eqUser("user_id", userId)],
    ["emergency_actions", eqUser("user_id", userId)],
    ["conversation_follow_ups", eqUser("user_id", userId)],
    ["audit_log", (q) => q.eq("actor_id", userId)],
    ["lgpd_requests", eqUser("user_id", userId)],
    ["error_events", eqUser("user_id", userId)],
  ];
  for (const [name, build] of specs) {
    const table =
      name === "messages_sent"
        ? "messages"
        : name === "attachments_sent"
          ? "attachments"
          : name === "reports_made"
            ? "reports"
            : name;
    tables[name] = await fetchAll(admin, table, build);
  }
  // Push: sem endpoint/chaves (segredo do aparelho), só metadados.
  const push = await fetchAll(admin, "push_subscriptions", eqUser("user_id", userId));
  tables["push_subscriptions"] = push.map((row) => {
    const { endpoint: _e, auth: _a, p256dh: _p, ...rest } = row;
    return rest;
  });
  // Memória de IA pode não existir em todos os ambientes: erro aqui não aborta, mas fica no manifesto.
  let aiMemoryNote: string | null = null;
  try {
    tables["ai_user_memory"] = await fetchAll(admin, "ai_user_memory", eqUser("user_id", userId));
  } catch (e) {
    aiMemoryNote = e instanceof Error ? e.message : "indisponível";
    tables["ai_user_memory"] = [];
  }
  const manifest = {
    exported_at: new Date().toISOString(),
    user_id: userId,
    email,
    truncated: false,
    counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])),
    notes: [
      "Mensagens recebidas e dados da contraparte não são incluídos.",
      "Arquivos de anexos não vão dentro deste pacote; os metadados e caminhos estão em attachments_sent.",
      "Dados guardados só neste aparelho (histórico local da IA, fila offline) não entram na exportação do servidor.",
      ...(aiMemoryNote ? [`ai_user_memory não exportada: ${aiMemoryNote}`] : []),
    ],
  };
  return { manifest, tables };
}

async function removeStoragePrefix(admin: Admin, bucket: string, prefix: string) {
  const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error) throw new Error(`Falha ao listar ${bucket}/${prefix}: ${error.message}`);
  const paths = (data ?? []).filter((f) => f.id).map((f) => `${prefix}/${f.name}`);
  if (paths.length === 0) return;
  const { error: rmErr } = await admin.storage.from(bucket).remove(paths);
  if (rmErr) throw new Error(`Falha ao remover arquivos de ${bucket}: ${rmErr.message}`);
}

async function processDelete(admin: Admin, userId: string) {
  // 1) Arquivos próprios: exportações anteriores e anexos enviados.
  await removeStoragePrefix(admin, "lgpd-exports", userId);
  const atts = await fetchAll(admin, "attachments", eqUser("sender_id", userId));
  const attPaths = atts
    .map((a) => a.storage_path)
    .filter((p): p is string => typeof p === "string" && p.length > 0);
  if (attPaths.length > 0) {
    const { error } = await admin.storage.from("consultation-files").remove(attPaths);
    if (error) throw new Error(`Falha ao remover anexos: ${error.message}`);
  }
  // 2) Tabelas sem FK para auth.users e bloqueadores de FK.
  const del = async (table: string, col: string) => {
    const { error } = await admin
      .from(table as never)
      .delete()
      .eq(col, userId);
    if (error) throw new Error(`Falha ao apagar ${table}: ${error.message}`);
  };
  await del("favorite_volunteers", "user_id");
  await del("favorite_volunteers", "volunteer_id");
  await del("nps_responses", "user_id");
  await del("error_events", "user_id");
  await del("push_delivery_log", "user_id");
  await del("message_reactions", "user_id");
  await del("blocked_words", "created_by");
  for (const [table, col] of [
    ["flagged_users", "reviewed_by"],
    ["crisis_escalations", "acknowledged_by"],
  ] as const) {
    const { error } = await admin
      .from(table as never)
      .update({ [col]: null } as never)
      .eq(col, userId);
    if (error) throw new Error(`Falha ao liberar ${table}: ${error.message}`);
  }
  // 3) Só então apaga a conta (cascade cuida do restante).
  const { error: delErr } = await admin.auth.admin.deleteUser(userId);
  if (delErr) throw new Error(delErr.message);
}

async function processRequest(
  requestId: string,
  kind: "export" | "delete",
  format: "json" | "csv",
  userId: string,
  email: string | null,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  if (kind === "delete") {
    await processDelete(supabaseAdmin, userId);
    return;
  }
  const { manifest, tables } = await collectExport(supabaseAdmin, userId, email);
  let body: string;
  let contentType: string;
  let ext: string;
  if (format === "csv") {
    const sections = [`# manifesto\n${JSON.stringify(manifest, null, 2)}`];
    for (const [name, rows] of Object.entries(tables)) {
      sections.push(`# ${name}\n${toCsv(rows) || "(vazio)"}`);
    }
    body = sections.join("\n\n");
    contentType = "text/csv";
    ext = "csv";
  } else {
    body = JSON.stringify({ manifest, ...tables }, null, 2);
    contentType = "application/json";
    ext = "json";
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const path = `${userId}/${stamp}-${requestId}.${ext}`;
  const { error: upErr } = await supabaseAdmin.storage
    .from("lgpd-exports")
    .upload(path, new Blob([body], { type: contentType }), { contentType, upsert: false });
  if (upErr) throw new Error(upErr.message);
  const { error: updErr } = await supabaseAdmin
    .from("lgpd_requests")
    .update({ status: "completed", file_path: path, completed_at: new Date().toISOString() })
    .eq("id", requestId);
  if (updErr) {
    await supabaseAdmin.storage
      .from("lgpd-exports")
      .remove([path])
      .catch(() => undefined);
    throw new Error(updErr.message);
  }
}

export const createLgpdRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => createSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    const email = (claims.email as string | undefined) ?? null;
    const isAnonymous = Boolean((claims as Record<string, unknown>).is_anonymous);
    if (isAnonymous) {
      if (data.kind === "delete" && (data.confirm ?? "").trim().toUpperCase() !== "EXCLUIR") {
        throw new Error('Digite "EXCLUIR" para confirmar a exclusão.');
      }
    } else {
      if (!email) throw new Error("Não foi possível identificar seu e-mail.");
      if (!data.password) throw new Error("Confirme sua senha para prosseguir.");
      const ok = await reauthenticate(email, data.password);
      if (!ok) throw new Error("Senha incorreta. Confirme sua identidade para prosseguir.");
    }

    // Sem solicitações concorrentes do mesmo usuário.
    const { data: active } = await supabase
      .from("lgpd_requests")
      .select("id")
      .eq("user_id", userId)
      .in("status", ["pending", "processing"])
      .limit(1);
    if (active && active.length > 0) {
      throw new Error("Já existe uma solicitação em andamento. Aguarde ela terminar.");
    }

    const { data: row, error } = await supabase
      .from("lgpd_requests")
      .insert({
        user_id: userId,
        kind: data.kind,
        format: data.kind === "export" ? (data.format ?? "json") : null,
        status: "processing",
      })
      .select("id")
      .single();
    if (error || !row) throw new Error(error?.message ?? "Falha ao registrar a solicitação.");

    // Auditoria via log_audit_service (service_role). Antes era rpc
    // "log_audit" pelo cliente autenticado — EXECUTE revogado, erro ignorado,
    // auditoria silenciosamente quebrada. Falha aqui NÃO é silenciada: marca
    // a solicitação como failed (para não ficar presa em "processing") e
    // propaga o erro.
    try {
      await writeAudit({
        actorId: userId,
        action: data.kind === "export" ? "lgpd.export.requested" : "lgpd.delete.requested",
        targetType: "lgpd_request",
        targetId: row.id,
        subjectId: userId,
        metadata: { format: data.format ?? null },
      });
    } catch (e) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin
        .from("lgpd_requests")
        .update({
          status: "failed",
          error: e instanceof Error ? e.message : "Falha ao registrar auditoria",
          completed_at: new Date().toISOString(),
        })
        .eq("id", row.id)
        .then(
          () => undefined,
          () => undefined,
        );
      throw e instanceof Error ? e : new Error("Falha ao registrar auditoria.");
    }

    // Processa na própria requisição: sem fire-and-forget que pode morrer
    // com a resposta e deixar a solicitação presa em "processing".
    try {
      await processRequest(row.id, data.kind, data.format ?? "json", userId, email);
    } catch (e) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin
        .from("lgpd_requests")
        .update({
          status: "failed",
          error: e instanceof Error ? e.message : "Erro desconhecido",
          completed_at: new Date().toISOString(),
        })
        .eq("id", row.id)
        .then(
          () => undefined,
          () => undefined,
        );
      throw e instanceof Error ? e : new Error("Falha ao processar a solicitação.");
    }
    return { id: row.id };
  });

export const listLgpdRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("lgpd_requests")
      .select("id, kind, format, status, file_path, error, created_at, completed_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getLgpdDownloadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: req, error } = await context.supabase
      .from("lgpd_requests")
      .select("file_path, user_id, status, completed_at")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!req || req.user_id !== context.userId) throw new Error("Solicitação não encontrada.");
    if (req.status !== "completed" || !req.file_path)
      throw new Error("Arquivo ainda não está pronto.");
    // Exportação expira em 7 dias: depois disso o arquivo é removido.
    const ageMs = req.completed_at ? Date.now() - new Date(req.completed_at).getTime() : 0;
    if (ageMs > 7 * 24 * 60 * 60 * 1000) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.storage
        .from("lgpd-exports")
        .remove([req.file_path])
        .catch(() => undefined);
      throw new Error("Esta exportação expirou. Solicite uma nova.");
    }
    const { data: signed, error: signErr } = await context.supabase.storage
      .from("lgpd-exports")
      .createSignedUrl(req.file_path, 60 * 10);
    if (signErr || !signed) throw new Error(signErr?.message ?? "Falha ao gerar link de download.");
    return { url: signed.signedUrl };
  });
