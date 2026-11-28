import { Router } from 'express'
import { authenticateToken } from '../middleware/auth.middleware'
import {
  getTasks,
  getTaskById,
  createTask,
  updateTask,
  deleteTask,
} from '../controllers/task.controller'

const router = Router()

router.get('/', authenticateToken, getTasks)
router.get('/:id', authenticateToken, getTaskById)
router.post('/', authenticateToken, createTask)
router.put('/:id', authenticateToken, updateTask)
router.delete('/:id', authenticateToken, deleteTask)

export default router
