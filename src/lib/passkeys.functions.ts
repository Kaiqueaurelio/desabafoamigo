import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import {
  passkeyAuthOptionsSchema,
  passkeyAuthVerifySchema,
  passkeyRegisterOptionsSchema,
  passkeyRegisterVerifySchema,
  passkeyTokenSchema,
} from "@/lib/server-input-schemas";

// -------------------------------------------------------------------- Registration

export const passkeyRegisterOptions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => passkeyRegisterOptionsSchema.parse(data))
  .handler(async () => {
    throw new Error(
      "Chaves de acesso estão temporariamente indisponíveis. Use senha + código de 6 dígitos.",
    );
  });

export const passkeyRegisterVerify = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => passkeyRegisterVerifySchema.parse(data))
  .handler(async () => {
    throw new Error(
      "Chaves de acesso estão temporariamente indisponíveis. Use senha + código de 6 dígitos.",
    );
  });

// --------------------------------------------------------------- Authentication (login)

export const passkeyAuthOptions = createServerFn({ method: "POST" })
  .validator((data: unknown) => passkeyAuthOptionsSchema.parse(data))
  .handler(async () => {
    throw new Error(
      "Chaves de acesso estão temporariamente indisponíveis. Use senha + código de 6 dígitos.",
    );
  });

export const passkeyAuthVerify = createServerFn({ method: "POST" })
  .validator((data: unknown) => passkeyAuthVerifySchema.parse(data))
  .handler(async () => {
    throw new Error(
      "Chaves de acesso estão temporariamente indisponíveis. Use senha + código de 6 dígitos.",
    );
  });

// -------------------------------------------------- Server-side guard for the token
export const passkeyTokenValid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => passkeyTokenSchema.parse(data))
  .handler(async () => {
    // Passkeys estão desativadas: nenhum token antigo é aceito, mesmo que
    // tenha sido emitido antes da desativação ou não tenha expiração.
    return { valid: false as const };
  });

// ---------------------------------------------------------------------- Management

export const listMyPasskeys = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("webauthn_credentials")
      .select("id, device_name, scope, created_at, last_used_at, device_type, backed_up")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    return { credentials: data ?? [] };
  });

export const deleteMyPasskey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await context.supabase
      .from("webauthn_credentials")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    return { ok: true };
  });
