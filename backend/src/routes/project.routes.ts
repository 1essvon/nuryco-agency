import { Router } from 'express'
import {
  getProjects,
  getProjectById,
  createProject,
} from '../controllers/project.controller'
import { authenticateToken } from '../middleware/auth.middleware'

const router = Router()

router.get('/', authenticateToken, getProjects)
router.post('/', authenticateToken, createProject)
router.get('/:id', authenticateToken, getProjectById)

export default router
