import type { NotificationType } from '@prisma/client'
import prisma from '../config/prisma'
import { getSettings, noUpdateCutoff, type Settings } from './settings'
import { notifyRoles, notifyUsers } from './notify'

const REMINDER_TOGGLE: Partial<Record<NotificationType, keyof Settings>> = {
  H_7: 'reminderH7Enabled',
  H_3: 'reminderH3Enabled',
  // H-1 reminders to the assignee are always sent; the H-1 *escalation* to
  // Manager/Founder is controlled by escalationH1Enabled.
}

const REMINDER_TEXT: Partial<Record<NotificationType, string>> = {
  H_7: '7 hari lagi',
  H_3: '3 hari lagi',
  H_1: 'besok',
}

export interface RunResult {
  sent: number
  skipped: number
  atRisk: number
  noUpdate: number
  postLate: number
}

/**
 * UC-10 runner. Idempotent: every effect is guarded by a compare-and-set or
 * an "already exists" check, so running it twice (e.g. overlapping cron
 * invocations) produces no duplicates.
 */
export async function runDeadlineNotifications(now = new Date()): Promise<RunResult> {
  const settings = await getSettings()
  const result: RunResult = { sent: 0, skipped: 0, atRisk: 0, noUpdate: 0, postLate: 0 }

  // 1. Due H-7 / H-3 / H-1 reminders.
  const due = await prisma.scheduledNotification.findMany({
    where: { status: 'PENDING', sendAt: { lte: now } },
    take: 500,
    orderBy: { sendAt: 'asc' },
    include: {
      task: {
        select: {
          id: true,
          title: true,
          status: true,
          deadline: true,
          assignments: { where: { status: 'ACTIVE' }, select: { userId: true } },
        },
      },
    },
  })

  for (const item of due) {
    const toggle = REMINDER_TOGGLE[item.type]
    const stillAssigned = item.task.assignments.some((a) => a.userId === item.userId)
    const cancel =
      item.task.status === 'COMPLETED' ||
      !stillAssigned ||
      !item.task.deadline ||
      item.task.deadline.getTime() < now.getTime() ||
      (toggle !== undefined && !settings[toggle])

    const claimed = await prisma.scheduledNotification.updateMany({
      where: { id: item.id, status: 'PENDING' },
      data: cancel ? { status: 'CANCELLED' } : { status: 'SENT', sentAt: now },
    })
    if (claimed.count === 0) continue
    if (cancel) {
      result.skipped += 1
      continue
    }
    await prisma.notification.create({
      data: {
        userId: item.userId,
        taskId: item.taskId,
        type: item.type,
        title: `Pengingat tenggat (${item.type.replace('_', '-')})`,
        message: `Tenggat "${item.task.title}" ${REMINDER_TEXT[item.type] ?? 'segera'}.`,
      },
    })
    result.sent += 1
  }

  // 2. H-1 without progress: red card + notify Manager and Founder.
  if (settings.escalationH1Enabled) {
    const critical = new Date(now.getTime() + settings.criticalDeadlineDays * 86400000)
    const tasks = await prisma.task.findMany({
      where: {
        atRiskAt: null,
        status: { in: ['TODO', 'IN_PROGRESS', 'REVISION'] },
        deadline: { not: null, lte: critical },
        project: { status: 'ACTIVE' },
      },
      select: { id: true, title: true },
      take: 500,
    })
    for (const task of tasks) {
      const flagged = await prisma.task.updateMany({
        where: { id: task.id, atRiskAt: null },
        data: { atRiskAt: now },
      })
      if (flagged.count === 0) continue
      await prisma.$transaction(async (tx) => {
        const open = await tx.escalation.findFirst({
          where: { taskId: task.id, type: 'AT_RISK', status: 'OPEN' },
          select: { id: true },
        })
        if (!open) await tx.escalation.create({ data: { taskId: task.id, type: 'AT_RISK' } })
        await notifyRoles(tx, ['FOUNDER', 'MANAGEMENT'], {
          type: 'AT_RISK',
          title: 'Tugas berisiko telat',
          message: `"${task.title}" mendekati tenggat tanpa draf.`,
          taskId: task.id,
        })
      })
      result.atRisk += 1
    }
  }

  // 3. "Tanpa pembaruan" detection.
  if (settings.noUpdateDetection) {
    const stale = await prisma.task.findMany({
      where: {
        status: { in: ['TODO', 'IN_PROGRESS', 'REVISION'] },
        statusUpdatedAt: { lt: noUpdateCutoff(settings, now) },
        project: { status: 'ACTIVE' },
        escalations: { none: { type: 'NO_UPDATE', status: 'OPEN' } },
      },
      select: { id: true, title: true, statusUpdatedAt: true },
      take: 500,
    })
    for (const task of stale) {
      await prisma.$transaction(async (tx) => {
        await tx.escalation.create({ data: { taskId: task.id, type: 'NO_UPDATE' } })
        await notifyRoles(tx, ['MANAGEMENT', 'FOUNDER'], {
          type: 'NO_UPDATE',
          title: 'Tugas tanpa pembaruan',
          message: `"${task.title}" tidak diperbarui selama ${settings.noUpdateDays} hari.`,
          taskId: task.id,
        })
      })
      result.noUpdate += 1
    }
  }

  // 4. Late posting.
  if (settings.latePostingWarning) {
    const late = await prisma.task.findMany({
      where: {
        scheduledPostAt: { lt: now },
        postedAt: null,
        notifications: { none: { type: 'POST_LATE' } },
      },
      select: { id: true, title: true, assignments: { where: { status: 'ACTIVE' }, select: { userId: true } } },
      take: 500,
    })
    for (const task of late) {
      await prisma.$transaction(async (tx) => {
        const n = { type: 'POST_LATE' as const, title: 'Posting terlambat', message: `Jadwal posting "${task.title}" terlewat.`, taskId: task.id }
        await notifyRoles(tx, ['FOUNDER', 'MANAGEMENT'], n)
        await notifyUsers(tx, task.assignments.map((a) => a.userId), n)
      })
      result.postLate += 1
    }
  }

  // TODO(FH-16): when settings.dailyEmailDigest is on, send the daily summary
  // email. The toggle is stored but no email provider is configured yet.
  return result
}
