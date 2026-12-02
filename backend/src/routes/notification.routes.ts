import { Router } from 'express'
import { authenticateToken } from '../middleware/auth.middleware'
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../controllers/notification.controller'

// Every role reads only its own notifications.
const router = Router()
router.use(authenticateToken)
router.get('/', listNotifications)
router.post('/read-all', markAllNotificationsRead)
router.patch('/:id/read', markNotificationRead)
export default router
