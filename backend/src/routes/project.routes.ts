import { Router } from 'express'
import {
  getProjects,
  getProjectById,
  createProject,
  updateProject,
  archiveProject,
} from '../controllers/project.controller'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'

const router = Router()

router.get('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getProjects)
router.post('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), createProject)
router.get('/:id', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getProjectById)

router.put('/:id', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), updateProject)
router.post('/:id/archive', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), archiveProject)

export default router
