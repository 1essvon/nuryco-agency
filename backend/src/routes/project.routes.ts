import { Router } from 'express'
import {
  getProjects,
  getProjectById,
  createProject,
} from '../controllers/project.controller'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'

const router = Router()

router.get('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getProjects)
router.post('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), createProject)
router.get('/:id', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getProjectById)

export default router
