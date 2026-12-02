import { Router } from 'express'
import { authenticateToken } from '../middleware/auth.middleware'
import { getCalendar } from '../controllers/calendar.controller'

// UC-08: all roles; the controller scopes freelancers to their own tasks.
const router = Router()
router.get('/', authenticateToken, getCalendar)
export default router
