import { Router } from 'express'
import { getDashboardSummary } from '../controllers/dashboard.controller'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'

const router = Router()

router.get('/summary', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getDashboardSummary)

export default router