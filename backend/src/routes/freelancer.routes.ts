import { Router } from 'express'
import {
  getFreelancers,
  createFreelancer,
  updateFreelancer,
  toggleFreelancerStatus,
} from '../controllers/freelancer.controller'
import { authenticateToken } from '../middleware/auth.middleware'

const router = Router()

router.get('/', authenticateToken, getFreelancers)
router.post('/', authenticateToken, createFreelancer)
router.put('/:id', authenticateToken, updateFreelancer)
router.patch('/:id/status', authenticateToken, toggleFreelancerStatus)

export default router
