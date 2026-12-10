import { z } from "zod";

export const queueEnqueueSchema = z
  .object({
    topic: z.string().trim().min(1).max(500),
    urgency: z.enum(["low", "medium", "high"]).default("low"),
    preferredLang: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/)
      .max(10)
      .default("pt-BR"),
  })
  .strict();

export const queueIdSchema = z
  .object({
    queueId: z.string().uuid(),
  })
  .strict();

const passkeyScopeSchema = z.enum(["admin", "pro", "user"]);

export const passkeyRegisterOptionsSchema = z
  .object({
    scope: passkeyScopeSchema.optional(),
    deviceName: z.string().trim().min(1).max(60).optional(),
  })
  .strict();

export const passkeyRegisterVerifySchema = z
  .object({
    response: z.unknown(),
    scope: passkeyScopeSchema.optional(),
    deviceName: z.string().trim().min(1).max(60).optional(),
  })
  .strict();

export const passkeyAuthOptionsSchema = z
  .object({
    email: z.string().trim().email().max(254).optional(),
    scope: passkeyScopeSchema.optional(),
  })
  .strict();

export const passkeyAuthVerifySchema = z
  .object({
    response: z.unknown(),
    email: z.string().trim().email().max(254).optional(),
    scope: passkeyScopeSchema.optional(),
  })
  .strict();

export const passkeyTokenSchema = z
  .object({
    token: z.string().min(1).max(4096),
    scope: passkeyScopeSchema.optional(),
  })
  .strict();
