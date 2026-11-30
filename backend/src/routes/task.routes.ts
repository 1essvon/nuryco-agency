import { Router } from 'express'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'
import {
  getTasks,
  getTaskById,
  createTask,
  updateTask,
  deleteTask,
} from '../controllers/task.controller'

const router = Router()

router.get('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getTasks)
router.get('/:id', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), getTaskById)
router.post('/', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), createTask)
router.put('/:id', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), updateTask)
router.delete('/:id', authenticateToken, authorizeRoles('FOUNDER', 'MANAGEMENT'), deleteTask)

export default router
