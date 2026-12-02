import { z } from 'zod'

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100, 'Nama maksimal 100 karakter'),
  // FH-17 / MH-16 / FR-11 "Nomor telepon" (UML User.noWA).
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{8,20}$/, 'Nomor telepon tidak valid').nullish().or(z.literal('')),
})

export const changePasswordSchema = z.object({
  currentPassword: z.string()
    .min(1, 'Password lama wajib diisi')
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password lama terlalu panjang'),
  newPassword: z.string()
    .min(8, 'Password baru minimal 8 karakter')
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password baru maksimal 72 byte'),
  confirmPassword: z.string().min(1, 'Konfirmasi password wajib diisi').max(1024, 'Konfirmasi password terlalu panjang'),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: 'Konfirmasi password tidak cocok',
  path: ['confirmPassword'],
})
