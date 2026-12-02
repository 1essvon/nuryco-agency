import type { AssetCategory, Prisma } from '@prisma/client'
import { z } from 'zod'
import prisma from '../config/prisma'
import { currentUser, handler, HttpError, parseBody, UUID_RE, uuidParam } from '../lib/http'

const CATEGORIES: AssetCategory[] = ['BRAND', 'REFERENCE', 'TEMPLATE', 'PHOTO', 'FOOTAGE']

/** Freelancers see general assets (no project) and assets of their assigned projects. */
function visibleTo(userId: string, role: string): Prisma.AssetWhereInput {
  if (role !== 'FREELANCER') return {}
  return {
    OR: [
      { projectId: null },
      { project: { tasks: { some: { assignments: { some: { userId, status: 'ACTIVE' } } } } } },
    ],
  }
}

/** GET /api/assets?category=&search=&projectId=&branchId= — UC-16 / FH-14. */
export const listAssets = handler('mengambil aset', async (req, res) => {
  const me = currentUser(req)
  const category = String(req.query.category ?? '').toUpperCase()
  const search = String(req.query.search ?? '').trim().slice(0, 100)
  const projectId = String(req.query.projectId ?? '').trim()
  const branchId = String(req.query.branchId ?? '').trim()
  if (category && !CATEGORIES.includes(category as AssetCategory)) throw new HttpError(400, 'Kategori aset tidak valid')
  if ((projectId && !UUID_RE.test(projectId)) || (branchId && !UUID_RE.test(branchId))) {
    throw new HttpError(400, 'Filter tidak valid')
  }
  const where: Prisma.AssetWhereInput = {
    AND: [
      visibleTo(me.id, me.role),
      category ? { category: category as AssetCategory } : {},
      projectId ? { projectId } : {},
      branchId ? { OR: [{ branchId }, { project: { branchId } }] } : {},
      search
        ? { OR: [{ name: { contains: search, mode: 'insensitive' } }, { fileUrl: { contains: search, mode: 'insensitive' } }] }
        : {},
    ],
  }
  const data = await prisma.asset.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 300,
    include: {
      project: { select: { id: true, name: true } },
      branch: { select: { id: true, name: true } },
      uploadedBy: { select: { id: true, name: true } },
      _count: { select: { downloads: true } },
    },
  })
  res.json({ success: true, data })
})

const assetSchema = z.object({
  name: z.string().trim().min(1, 'Nama aset wajib diisi').max(200),
  fileUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => {
      try {
        const u = new URL(v)
        return u.protocol === 'https:' && !u.username && !u.password
      } catch {
        return false
      }
    }, 'Tautan aset harus URL HTTPS yang valid'),
  category: z.enum(['BRAND', 'REFERENCE', 'TEMPLATE', 'PHOTO', 'FOOTAGE'], { message: 'Kategori aset tidak valid' }),
  projectId: z.string().regex(UUID_RE).nullish(),
  branchId: z.string().regex(UUID_RE).nullish(),
  takenAt: z.string().max(100).nullish(),
  fileType: z.string().max(100).nullish(),
  confirmDuplicate: z.boolean().optional(),
})

/** POST /api/assets — Founder (Figma), Manager, Freelancer (UC-16). */
export const createAsset = handler('menambahkan aset', async (req, res) => {
  const me = currentUser(req)
  const input = parseBody(assetSchema, req.body)
  const takenAt = input.takenAt ? new Date(input.takenAt) : null
  if (takenAt && Number.isNaN(takenAt.getTime())) throw new HttpError(400, 'Tanggal pengambilan tidak valid')

  if (input.projectId) {
    const project = await prisma.project.findUnique({ where: { id: input.projectId }, select: { id: true, branchId: true } })
    if (!project) throw new HttpError(404, 'Proyek tidak ditemukan')
    if (me.role === 'FREELANCER') {
      const assigned = await prisma.taskAssignment.findFirst({
        where: { userId: me.id, status: 'ACTIVE', task: { projectId: input.projectId } },
        select: { id: true },
      })
      if (!assigned) throw new HttpError(403, 'Anda hanya dapat menambah aset untuk proyek yang ditugaskan')
    }
  } else if (me.role === 'FREELANCER') {
    throw new HttpError(400, 'Pilih proyek untuk aset ini')
  }

  // UC-16: warn on duplicates (same link, or same name in the same project).
  if (!input.confirmDuplicate) {
    const duplicate = await prisma.asset.findFirst({
      where: {
        OR: [
          { fileUrl: input.fileUrl },
          { name: { equals: input.name, mode: 'insensitive' }, projectId: input.projectId ?? null },
        ],
      },
      select: { id: true, name: true, fileUrl: true },
    })
    if (duplicate) {
      throw new HttpError(409, 'Aset serupa sudah ada. Kirim ulang dengan konfirmasi untuk tetap menyimpan.', {
        code: 'DUPLICATE_ASSET',
        duplicate,
      })
    }
  }

  const asset = await prisma.asset.create({
    data: {
      name: input.name,
      fileUrl: input.fileUrl,
      category: input.category,
      projectId: input.projectId ?? null,
      branchId: input.branchId ?? null,
      takenAt,
      fileType: input.fileType ?? null,
      uploadedById: me.id,
    },
  })
  res.status(201).json({ success: true, message: 'Aset ditambahkan', data: asset })
})

/** DELETE /api/assets/:id?confirm=true — requires explicit confirmation. */
export const deleteAsset = handler('menghapus aset', async (req, res) => {
  const me = currentUser(req)
  const id = uuidParam(req, 'id', 'ID aset')
  if (req.query.confirm !== 'true') {
    throw new HttpError(400, 'Penghapusan aset memerlukan konfirmasi', { code: 'CONFIRM_REQUIRED' })
  }
  const asset = await prisma.asset.findUnique({ where: { id }, select: { uploadedById: true } })
  if (!asset) throw new HttpError(404, 'Aset tidak ditemukan')
  if (me.role === 'FREELANCER' && asset.uploadedById !== me.id) {
    throw new HttpError(403, 'Anda hanya dapat menghapus aset yang Anda tambahkan')
  }
  await prisma.asset.delete({ where: { id } })
  res.json({ success: true, message: 'Aset dihapus' })
})

/** POST /api/assets/:id/download — UC-17: checks access, logs, returns the link. */
export const downloadAsset = handler('mengunduh aset', async (req, res) => {
  const me = currentUser(req)
  const id = uuidParam(req, 'id', 'ID aset')
  const asset = await prisma.asset.findFirst({
    where: { AND: [{ id }, visibleTo(me.id, me.role)] },
    select: { id: true, fileUrl: true, name: true },
  })
  if (!asset) throw new HttpError(404, 'Aset tidak ditemukan atau tidak dapat diakses')
  await prisma.assetDownloadLog.create({ data: { assetId: id, userId: me.id } })
  res.json({ success: true, data: { url: asset.fileUrl, name: asset.name } })
})

/** GET /api/assets/:id/downloads — download log (Founder/Manager). */
export const assetDownloadLog = handler('mengambil log unduhan', async (req, res) => {
  const id = uuidParam(req, 'id', 'ID aset')
  const data = await prisma.assetDownloadLog.findMany({
    where: { assetId: id },
    orderBy: { downloadedAt: 'desc' },
    take: 200,
    include: { user: { select: { id: true, name: true, role: true } } },
  })
  res.json({ success: true, data })
})
