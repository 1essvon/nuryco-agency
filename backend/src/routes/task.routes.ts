import { Router } from 'express'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'
import {
  getTasks,
  getTaskById,
  createTask,
  updateTask,
  deleteTask,
  takeoverTask,
  markTaskPosted,
  listComments,
  addComment,
} from '../controllers/task.controller'

const router = Router()
const staff = authorizeRoles('FOUNDER', 'MANAGEMENT')

router.use(authenticateToken)

router.get('/', staff, getTasks)
router.post('/', staff, createTask)
// Comments are shared by every role; freelancers only on their own tasks.
router.get('/:id/comments', authorizeRoles('FOUNDER', 'MANAGEMENT', 'FREELANCER'), listComments)
router.post('/:id/comments', authorizeRoles('FOUNDER', 'MANAGEMENT', 'FREELANCER'), addComment)
router.post('/:id/takeover', staff, takeoverTask)
router.patch('/:id/posted', staff, markTaskPosted)
router.get('/:id', staff, getTaskById)
router.put('/:id', staff, updateTask)
router.delete('/:id', staff, deleteTask)

export default router
