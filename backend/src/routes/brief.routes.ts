
import { Router } from 'express'
import {
  getBriefs,
  createBrief,
  deleteBrief,
  updateBrief,
  getBriefById,
} from '../controllers/brief.controller'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'
import { getPlanner, savePlanner } from '../controllers/planner.controller'

const router = Router()

router.get('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getBriefs)
router.post('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), createBrief)
router.delete('/:id', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), deleteBrief)

router.get('/:id', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getBriefById)
router.put('/:id', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), updateBrief)

router.get('/:id/planner', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getPlanner)
router.put('/:id/planner', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), savePlanner)

export default router
