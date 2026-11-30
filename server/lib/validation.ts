import type { Response } from 'express'
import { z } from 'zod'
import { config } from '../config.ts'

/** Regras de validação no servidor (todas as entradas passam por aqui). */

export const passwordSchema = z
  .string()
  .min(10, 'A palavra-passe deve ter pelo menos 10 caracteres.')
  .max(200, 'A palavra-passe é demasiado longa.')
  .refine((p) => /[A-Za-zÀ-ÿ]/.test(p) && /\d/.test(p), 'A palavra-passe deve combinar letras e números.')

export const nameSchema = z.string().trim().min(2, 'Indica o nome (mínimo 2 caracteres).').max(80, 'O nome é demasiado longo.')

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(160)
  .email('Indica um email válido.')
  .refine(
    (e) => !config.allowedEmailDomains.length || config.allowedEmailDomains.includes(e.split('@')[1]),
    { message: `Usa um email ${config.allowedEmailDomains.map((d) => '@' + d).join(' ou ')}.` },
  )

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,32}$/, 'O nome de utilizador deve ter 3 a 32 caracteres (letras, números, «.», «_» ou «-»).')

/** Nome de utilizador opcional: vazio → null. */
const usernameOrNull = z.union([usernameSchema, z.literal(''), z.null()]).transform((v) => (v ? v : null))

/** Na criação: ausente ou vazio → null. */
export const optionalUsername = usernameOrNull.optional().transform((v) => v ?? null)

/**
 * Na edição: ausente → undefined (não mexe no valor guardado);
 * vazio ou null → remove o nome de utilizador.
 * (Corrige o bug em que ativar/desativar uma conta apagava o nome de utilizador.)
 */
const usernameUpdate = usernameOrNull.optional()

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Indica o email ou o nome de utilizador.').max(160),
  password: z.string().min(1, 'Indica a palavra-passe.').max(200),
})

export const newUserSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  username: optionalUsername,
  password: passwordSchema,
  role: z.enum(['admin', 'user']).default('user'),
})

/** Registo próprio: sem perfil (é sempre «colaborador») e sem campos extra. */
export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
})

export const setupSchema = newUserSchema.omit({ role: true }).extend({
  token: z.string().trim().min(1, 'Indica o código de configuração.').max(200),
})

export const updateUserSchema = z
  .object({
    name: nameSchema.optional(),
    email: emailSchema.optional(),
    username: usernameUpdate,
    role: z.enum(['admin', 'user']).optional(),
    active: z.boolean().optional(),
  })
  .strict()

export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.')

/** Valida e responde 400 com a primeira mensagem de erro, se falhar. */
export function parse<T>(schema: z.ZodType<T>, data: unknown, res: Response): T | null {
  const r = schema.safeParse(data)
  if (!r.success) {
    res.status(400).json({ error: r.error.issues[0]?.message ?? 'Dados inválidos.', field: r.error.issues[0]?.path?.[0] })
    return null
  }
  return r.data
}
