import { Router } from 'express'
import {
  getFreelancers,
  createFreelancer,
  updateFreelancer,
  toggleFreelancerStatus,
} from '../controllers/freelancer.controller'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'

const router = Router()

router.get('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getFreelancers)
router.post('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), createFreelancer)
router.put('/:id', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), updateFreelancer)
router.patch('/:id/status', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), toggleFreelancerStatus)

export default router
