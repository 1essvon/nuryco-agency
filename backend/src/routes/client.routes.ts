import { Router } from 'express'
import { getClients, createClient, createBranch } from '../controllers/client.controller'
import { authenticateToken } from '../middleware/auth.middleware'

const router = Router()

router.get('/', authenticateToken, getClients)
router.post('/', authenticateToken, createClient)
router.post('/:clientId/branches', authenticateToken, createBranch)

export default router
