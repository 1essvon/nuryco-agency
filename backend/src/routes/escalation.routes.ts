import { Router } from 'express'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'
import { listEscalations, resolveEscalation } from '../controllers/escalation.controller'

const router = Router()
router.use(authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'))
router.get('/', listEscalations)
router.patch('/:id', resolveEscalation)
export default router
