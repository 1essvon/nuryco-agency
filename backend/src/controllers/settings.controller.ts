import { z } from 'zod'
import prisma from '../config/prisma'
import { currentUser, handler, parseBody } from '../lib/http'
import { getSettings } from '../domain/settings'

const days = z.number().int().min(0).max(60)

const settingsSchema = z
  .object({
    reminderH7Enabled: z.boolean(),
    reminderH3Enabled: z.boolean(),
    escalationH1Enabled: z.boolean(),
    noUpdateDetection: z.boolean(),
    latePostingWarning: z.boolean(),
    dailyEmailDigest: z.boolean(),
    nearDeadlineDays: days.min(1),
    criticalDeadlineDays: days,
    noUpdateDays: days.min(1),
  })
  .partial()

/** GET /api/settings — Founder and Manager (read-only for Manager). */
export const readSettings = handler('mengambil aturan sistem', async (_req, res) => {
  res.json({ success: true, data: await getSettings() })
})

/** PUT /api/settings — Founder only (FH-16 Aturan Sistem). */
export const updateSettings = handler('menyimpan aturan sistem', async (req, res) => {
  const me = currentUser(req)
  const data = parseBody(settingsSchema, req.body)
  const merged = { ...(await getSettings()), ...data }
  if (merged.criticalDeadlineDays >= merged.nearDeadlineDays) {
    return res.status(400).json({
      success: false,
      message: 'Ambang kritis harus lebih kecil dari ambang mendekati',
    })
  }
  await prisma.systemSetting.upsert({
    where: { id: 1 },
    create: { id: 1, ...merged, updatedById: me.id },
    update: { ...data, updatedById: me.id },
  })
  // TODO(UC-10/FH-16): dailyEmailDigest is stored only; no email is sent yet.
  res.json({ success: true, message: 'Aturan sistem disimpan', data: merged })
})
