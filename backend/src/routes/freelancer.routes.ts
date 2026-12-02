import { Router } from 'express'
import {
  getFreelancers,
  createFreelancer,
  updateFreelancer,
  toggleFreelancerStatus,
} from '../controllers/freelancer.controller'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'

// Listing is shared (Manager needs it to assign tasks); mutations are UC-02
// (Kelola Akses Pengguna) and therefore Founder only.
const router = Router()

router.get('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getFreelancers)
router.post('/', authenticateToken, authorizeRoles('FOUNDER'), createFreelancer)
router.put('/:id', authenticateToken, authorizeRoles('FOUNDER'), updateFreelancer)
router.patch('/:id/status', authenticateToken, authorizeRoles('FOUNDER'), toggleFreelancerStatus)

export default router
