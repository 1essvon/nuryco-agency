
import { Router } from 'express'
import {
  getBriefs,
  createBrief,
  deleteBrief,
} from '../controllers/brief.controller'
import { authenticateToken } from '../middleware/auth.middleware'

const router = Router()

router.get('/', authenticateToken, getBriefs)
router.post('/', authenticateToken, createBrief)
router.delete('/:id', authenticateToken, deleteBrief)

export default router
