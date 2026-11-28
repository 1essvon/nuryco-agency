import { Router } from 'express'
import { getProjects } from '../controllers/project.controller'
import { authenticateToken } from '../middleware/auth.middleware'

const router = Router()

router.get('/', authenticateToken, getProjects)

export default router
