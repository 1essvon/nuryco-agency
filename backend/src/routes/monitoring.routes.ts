import { Router } from 'express'
import { getMonitoringTasks } from '../controllers/monitoring.controller'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'

const router = Router()

router.get('/tasks', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getMonitoringTasks)

export default router
