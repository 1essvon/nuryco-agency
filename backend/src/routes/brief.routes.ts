
import { Router } from 'express'
import {
  getBriefs,
  createBrief,
  deleteBrief,
} from '../controllers/brief.controller'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'

const router = Router()

router.get('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getBriefs)
router.post('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), createBrief)
router.delete('/:id', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), deleteBrief)

export default router
