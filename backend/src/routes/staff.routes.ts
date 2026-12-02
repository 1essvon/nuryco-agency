import { Router } from 'express'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'
import { listStaff } from '../controllers/user.controller'

const router = Router()
router.get('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), listStaff)
export default router
