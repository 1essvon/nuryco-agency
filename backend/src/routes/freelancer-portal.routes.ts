import { Router } from 'express'
import {
  getFreelancerTasks,
  getFreelancerTaskById,
  createFreelancerSubmission,
  getFreelancerSubmissions,
  updateMyTaskStatus,
  createHelpRequest,
  cancelHelpRequest,
  listMyHelpRequests,
  listMyBriefs,
  myReport,
  myHistory,
} from '../controllers/freelancer-portal.controller'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'

const router = Router()

router.use(authenticateToken)
router.use(authorizeRoles('FREELANCER'))

router.get('/tasks', getFreelancerTasks)
router.get('/tasks/:id', getFreelancerTaskById)
router.patch('/tasks/:id/status', updateMyTaskStatus)
router.post('/tasks/:id/submissions', createFreelancerSubmission)
router.post('/tasks/:id/help', createHelpRequest)
router.get('/help', listMyHelpRequests)
router.delete('/help/:id', cancelHelpRequest)
router.get('/submissions', getFreelancerSubmissions)
router.get('/briefs', listMyBriefs)
router.get('/report', myReport)
router.get('/history', myHistory)

export default router
