import type { Prisma, SystemSetting } from '@prisma/client'
import prisma from '../config/prisma'

type Db = Prisma.TransactionClient | typeof prisma

export const DEFAULT_SETTINGS: Omit<SystemSetting, 'id' | 'updatedAt' | 'updatedById'> = {
  reminderH7Enabled: true,
  reminderH3Enabled: true,
  escalationH1Enabled: true,
  noUpdateDetection: true,
  latePostingWarning: true,
  dailyEmailDigest: false,
  nearDeadlineDays: 3,
  criticalDeadlineDays: 1,
  noUpdateDays: 3,
}

export type Settings = typeof DEFAULT_SETTINGS

export async function getSettings(db: Db = prisma): Promise<Settings> {
  const row = await db.systemSetting.findUnique({ where: { id: 1 } })
  if (!row) return { ...DEFAULT_SETTINGS }
  const { id: _id, updatedAt: _u, updatedById: _b, ...rest } = row
  return rest
}

const DAY_MS = 24 * 60 * 60 * 1000

export type DeadlineState = 'SAFE' | 'NEAR' | 'CRITICAL' | 'OVERDUE' | 'NONE'

/** Calendar/Kanban colour: aman, mendekati, kritis, terlambat (UC-08). */
export function deadlineState(
  deadline: Date | null,
  settings: Pick<Settings, 'nearDeadlineDays' | 'criticalDeadlineDays'>,
  now = new Date(),
): DeadlineState {
  if (!deadline) return 'NONE'
  const diff = deadline.getTime() - now.getTime()
  if (diff < 0) return 'OVERDUE'
  const days = diff / DAY_MS
  if (days <= settings.criticalDeadlineDays) return 'CRITICAL'
  if (days <= settings.nearDeadlineDays) return 'NEAR'
  return 'SAFE'
}

/** Whole days until the deadline, rounded up (used for the "H-x" chip). */
export function daysUntil(deadline: Date | null, now = new Date()): number | null {
  if (!deadline) return null
  return Math.ceil((deadline.getTime() - now.getTime()) / DAY_MS)
}

export function noUpdateCutoff(settings: Pick<Settings, 'noUpdateDays'>, now = new Date()): Date {
  return new Date(now.getTime() - settings.noUpdateDays * DAY_MS)
}
