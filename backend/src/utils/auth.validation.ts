
import { z } from 'zod'

export const emailSchema = z.string().trim().email('Email tidak valid').max(254, 'Email terlalu panjang')
export const normalizedLoginEmailSchema = emailSchema.transform((email) =>
  email.toLowerCase(),
)

export const loginSchema = z.object({
  email: normalizedLoginEmailSchema,
  password: z.string()
    .min(1, 'Password wajib diisi')
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password terlalu panjang'),
})

export type LoginInput = z.infer<typeof loginSchema>
