import { Router } from 'express'
import {
  getFreelancerTasks,
  getFreelancerTaskById,
  createFreelancerSubmission,
  getFreelancerSubmissions,
} from '../controllers/freelancer-portal.controller'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'

const router = Router()

router.use(authenticateToken)
router.use(authorizeRoles('FREELANCER'))

router.get('/tasks', getFreelancerTasks)
router.get('/tasks/:id', getFreelancerTaskById)
router.post('/tasks/:id/submissions', createFreelancerSubmission)
router.get('/submissions', getFreelancerSubmissions)

export default router
