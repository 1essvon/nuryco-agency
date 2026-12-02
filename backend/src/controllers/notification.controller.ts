import type { NotificationType, Prisma } from '@prisma/client'
import prisma from '../config/prisma'
import { currentUser, handler, HttpError, uuidParam } from '../lib/http'

const REVIEW_TYPES: NotificationType[] = ['DRAFT_SUBMITTED', 'SUBMISSION_RECEIVED', 'SUBMISSION_APPROVED', 'REVISION_REQUESTED', 'TASK_DONE']
const ESCALATION_TYPES: NotificationType[] = ['AT_RISK', 'NO_UPDATE', 'HELP_REQUEST', 'REVISION_ESCALATION', 'POST_LATE', 'TAKEOVER']

/** GET /api/notifications?tab=all|unread|review|escalation (FH-06). */
export const listNotifications = handler('mengambil notifikasi', async (req, res) => {
  const me = currentUser(req)
  const tab = String(req.query.tab ?? 'all')
  const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit ?? '50'), 10) || 50))
  const where: Prisma.NotificationWhereInput = { userId: me.id }
  if (tab === 'unread') where.isRead = false
  else if (tab === 'review') where.type = { in: REVIEW_TYPES }
  else if (tab === 'escalation') where.type = { in: ESCALATION_TYPES }
  else if (tab !== 'all') throw new HttpError(400, 'Tab tidak valid')

  const [data, unread] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { task: { select: { id: true, title: true, status: true } } },
    }),
    prisma.notification.count({ where: { userId: me.id, isRead: false } }),
  ])
  res.json({ success: true, data, unread })
})

/** PATCH /api/notifications/:id/read */
export const markNotificationRead = handler('menandai notifikasi', async (req, res) => {
  const me = currentUser(req)
  const id = uuidParam(req, 'id', 'ID notifikasi')
  const result = await prisma.notification.updateMany({ where: { id, userId: me.id }, data: { isRead: true } })
  if (result.count === 0) throw new HttpError(404, 'Notifikasi tidak ditemukan')
  res.json({ success: true })
})

/** POST /api/notifications/read-all */
export const markAllNotificationsRead = handler('menandai notifikasi', async (req, res) => {
  const me = currentUser(req)
  const result = await prisma.notification.updateMany({ where: { userId: me.id, isRead: false }, data: { isRead: true } })
  res.json({ success: true, updated: result.count })
})
