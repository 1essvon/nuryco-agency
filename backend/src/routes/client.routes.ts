import { Router } from 'express'
import { getClients, createClient, createBranch } from '../controllers/client.controller'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'

const router = Router()

router.get('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getClients)
router.post('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), createClient)
router.post('/:clientId/branches', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), createBranch)

export default router
