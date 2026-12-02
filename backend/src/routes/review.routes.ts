import { Router } from 'express'
import {
  getReviews,
  getReviewById,
  approveSubmission,
  rejectSubmission,
  getReviewQueue,
} from '../controllers/review.controller'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'

const router = Router()

router.use(authenticateToken)
router.use(authorizeRoles('FOUNDER', 'MANAGEMENT'))

router.get('/', getReviews)
router.get('/queue', getReviewQueue)
router.get('/:id', getReviewById)
router.put('/:id/approve', approveSubmission)
router.put('/:id/reject', rejectSubmission)

export default router
