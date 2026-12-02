import type { Request, Response } from 'express'
import bcrypt from 'bcrypt'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import prisma from '../config/prisma'
import { currentUser, handler, HttpError, parseBody, uuidParam } from '../lib/http'
import { emailSchema } from '../utils/auth.validation'
import { performTakeover } from '../domain/takeover'

const userSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  specialization: true,
  ratePerWork: true,
  isActive: true,
  lockedUntil: true,
  createdAt: true,
} satisfies Prisma.UserSelect

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{8,20}$/, 'Nomor WhatsApp tidak valid')

const baseUserSchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi').max(200, 'Nama maksimal 200 karakter'),
  email: emailSchema.transform((e) => e.toLowerCase()),
  phone: phoneSchema.nullish(),
  role: z.enum(['MANAGEMENT', 'FREELANCER'], { message: 'Peran harus Manajer atau Freelancer' }),
  specialization: z.enum(['WRITER', 'DESIGNER', 'EDITOR']).nullish(),
  /// UC-19: tarif per karya (Freelancer only).
  ratePerWork: z.number().min(0, 'Tarif tidak boleh negatif').max(1_000_000_000).nullish(),
})

const createUserSchema = baseUserSchema
  .extend({
    password: z
      .string()
      .min(8, 'Password minimal 8 karakter')
      .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, 'Password terlalu panjang'),
  })
  .refine((d) => d.role !== 'FREELANCER' || !!d.specialization, {
    message: 'Spesialisasi wajib untuk Freelancer',
    path: ['specialization'],
  })

const updateUserSchema = baseUserSchema.partial()

const statusSchema = z.object({
  isActive: z.boolean(),
  confirm: z.boolean().optional(),
  takeoverToUserId: z.string().uuid().optional(),
  takeoverReason: z.string().trim().max(500).optional(),
})

/** GET /api/users — UC-02 (Founder only). */
export const listUsers = handler('mengambil data pengguna', async (req: Request, res: Response) => {
  const role = String(req.query.role ?? '')
  const search = String(req.query.search ?? '').trim().slice(0, 100)
  const where: Prisma.UserWhereInput = {
    ...(['FOUNDER', 'MANAGEMENT', 'FREELANCER'].includes(role) ? { role: role as never } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  }
  const users = await prisma.user.findMany({
    where,
    select: {
      ...userSelect,
      _count: {
        select: {
          assignments: { where: { status: 'ACTIVE', task: { status: { not: 'COMPLETED' } } } },
        },
      },
      assignments: {
        where: { status: 'ACTIVE' },
        select: { task: { select: { project: { select: { branch: { select: { name: true } } } } } } },
        take: 200,
      },
    },
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
  })
  res.json({
    success: true,
    data: users.map(({ _count, assignments, ...u }) => ({
      ...u,
      activeTaskCount: _count.assignments,
      // FH-15 "Cabang" column: branches of the projects the user works on.
      branches: [
        ...new Set(assignments.map((a) => a.task.project.branch?.name).filter((n): n is string => !!n)),
      ].sort(),
    })),
  })
})

/** POST /api/users — Founder creates Manager or Freelancer accounts. */
export const createUser = handler('menambahkan pengguna', async (req, res) => {
  const data = parseBody(createUserSchema, req.body)
  const exists = await prisma.user.findUnique({ where: { email: data.email }, select: { id: true } })
  if (exists) throw new HttpError(409, 'Email sudah digunakan')

  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      phone: data.phone ?? null,
      role: data.role,
      specialization: data.role === 'FREELANCER' ? data.specialization ?? null : null,
      ratePerWork: data.role === 'FREELANCER' ? data.ratePerWork ?? null : null,
      password: await bcrypt.hash(data.password, 10),
    },
    select: userSelect,
  })
  res.status(201).json({ success: true, message: 'Pengguna berhasil ditambahkan', data: user })
})

/** PUT /api/users/:id */
export const updateUser = handler('memperbarui pengguna', async (req, res) => {
  const id = uuidParam(req, 'id', 'ID pengguna')
  const data = parseBody(updateUserSchema, req.body)
  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } })
  if (!target) throw new HttpError(404, 'Pengguna tidak ditemukan')
  if (target.role === 'FOUNDER' && data.role) {
    throw new HttpError(400, 'Peran Founder tidak dapat diubah')
  }
  if (data.email) {
    const clash = await prisma.user.findFirst({
      where: { email: data.email, id: { not: id } },
      select: { id: true },
    })
    if (clash) throw new HttpError(409, 'Email sudah digunakan')
  }
  const role = data.role ?? target.role
  const roleChanged = data.role !== undefined && data.role !== target.role

  const user = await prisma.user.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.email !== undefined && { email: data.email }),
      ...(data.phone !== undefined && { phone: data.phone }),
      ...(data.role !== undefined && { role: data.role }),
      ...(data.specialization !== undefined && {
        specialization: role === 'FREELANCER' ? data.specialization : null,
      }),
      ...(data.ratePerWork !== undefined && { ratePerWork: role === 'FREELANCER' ? data.ratePerWork : null }),
      ...(role !== 'FREELANCER' && { specialization: null, ratePerWork: null }),
      // A role change must invalidate existing sessions.
      ...(roleChanged && { tokenVersion: { increment: 1 } }),
    },
    select: userSelect,
  })
  res.json({ success: true, message: 'Pengguna berhasil diperbarui', data: user })
})

/**
 * PATCH /api/users/:id/status — UC-02.
 * Deactivating an account that still holds active tasks returns 409
 * HAS_ACTIVE_TASKS with the list, unless `confirm: true`. With
 * `takeoverToUserId` the active tasks are first handed over (UC-12).
 */
export const setUserStatus = handler('mengubah status pengguna', async (req, res) => {
  const id = uuidParam(req, 'id', 'ID pengguna')
  const me = currentUser(req)
  const body = parseBody(statusSchema, req.body)

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true, isActive: true, name: true },
  })
  if (!target) throw new HttpError(404, 'Pengguna tidak ditemukan')
  if (target.id === me.id) throw new HttpError(400, 'Anda tidak dapat menonaktifkan akun sendiri')
  if (target.role === 'FOUNDER') throw new HttpError(400, 'Akun Founder tidak dapat dinonaktifkan')

  if (!body.isActive) {
    const activeTasks = await prisma.task.findMany({
      where: {
        status: { not: 'COMPLETED' },
        assignments: { some: { userId: id, status: 'ACTIVE' } },
      },
      select: { id: true, title: true, status: true, deadline: true },
    })

    if (activeTasks.length > 0 && !body.confirm) {
      throw new HttpError(
        409,
        `${target.name} masih memegang ${activeTasks.length} tugas aktif. Alihkan tugas (takeover) terlebih dahulu atau konfirmasi untuk tetap menonaktifkan.`,
        { code: 'HAS_ACTIVE_TASKS', activeTasks },
      )
    }

    if (activeTasks.length > 0 && body.takeoverToUserId) {
      for (const task of activeTasks) {
        await performTakeover({
          taskId: task.id,
          actorId: me.id,
          newOwnerId: body.takeoverToUserId,
          reason: body.takeoverReason || `Akun ${target.name} dinonaktifkan`,
        })
      }
    }
  }

  const result = await prisma.user.updateMany({
    where: { id, isActive: target.isActive },
    data: { isActive: body.isActive, tokenVersion: { increment: 1 }, ...(body.isActive && { lockedUntil: null, failedLoginAttempts: 0 }) },
  })
  if (result.count === 0) throw new HttpError(409, 'Status pengguna berubah. Muat ulang lalu coba kembali.')

  const user = await prisma.user.findUnique({ where: { id }, select: userSelect })
  res.json({
    success: true,
    message: body.isActive ? 'Akun berhasil diaktifkan' : 'Akun berhasil dinonaktifkan',
    data: user,
  })
})

/** POST /api/users/:id/unlock — Founder lifts a UC-01 lockout early. */
export const unlockUser = handler('membuka kunci akun', async (req, res) => {
  const id = uuidParam(req, 'id', 'ID pengguna')
  await prisma.user.update({ where: { id }, data: { lockedUntil: null, failedLoginAttempts: 0 } })
  res.json({ success: true, message: 'Kunci akun dibuka' })
})

/** GET /api/staff — active Founder/Manager accounts (takeover targets, UC-12). */
export const listStaff = handler('mengambil data staf', async (_req, res) => {
  const data = await prisma.user.findMany({
    where: { isActive: true, role: { in: ['FOUNDER', 'MANAGEMENT'] } },
    select: { id: true, name: true, role: true },
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
  })
  res.json({ success: true, data })
})

const resetSchema = z.object({
  password: z
    .string()
    .min(8, 'Password minimal 8 karakter')
    .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, 'Password terlalu panjang'),
})

/**
 * POST /api/users/:id/reset-password — "Lupa kata sandi?" (FH-01) is handled
 * by the Founder: sets a temporary password, ends sessions, lifts a lockout.
 */
export const resetUserPassword = handler('mengatur ulang kata sandi', async (req, res) => {
  const me = currentUser(req)
  const id = uuidParam(req, 'id', 'ID pengguna')
  const { password } = parseBody(resetSchema, req.body)
  if (id === me.id) throw new HttpError(400, 'Gunakan menu Profil untuk mengganti kata sandi Anda')
  const target = await prisma.user.findUnique({ where: { id }, select: { id: true } })
  if (!target) throw new HttpError(404, 'Pengguna tidak ditemukan')
  await prisma.user.update({
    where: { id },
    data: {
      password: await bcrypt.hash(password, 10),
      tokenVersion: { increment: 1 },
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  })
  res.json({ success: true, message: 'Kata sandi sementara disimpan. Sampaikan ke pengguna secara pribadi.' })
})
