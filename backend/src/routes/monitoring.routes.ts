import { Router } from 'express'
import { getMonitoringTasks } from '../controllers/monitoring.controller'
import { authenticateToken } from '../middleware/auth.middleware'

const router = Router()

router.get('/tasks', authenticateToken, getMonitoringTasks)

export default router
