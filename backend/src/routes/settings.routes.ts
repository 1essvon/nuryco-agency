import { Router } from 'express'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'
import { readSettings, updateSettings } from '../controllers/settings.controller'

const router = Router()
router.use(authenticateToken)
router.get('/', authorizeRoles('FOUNDER', 'MANAGEMENT'), readSettings)
router.put('/', authorizeRoles('FOUNDER'), updateSettings)
export default router
