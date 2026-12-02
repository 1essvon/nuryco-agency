import { Router } from 'express'
import { authenticateToken, authorizeRoles } from '../middleware/auth.middleware'
import { createUser, listUsers, resetUserPassword, setUserStatus, unlockUser, updateUser } from '../controllers/user.controller'

// UC-02 Kelola Akses Pengguna: Founder only.
const router = Router()
router.use(authenticateToken, authorizeRoles('FOUNDER'))
router.get('/', listUsers)
router.post('/', createUser)
router.put('/:id', updateUser)
router.patch('/:id/status', setUserStatus)
router.post('/:id/unlock', unlockUser)
router.post('/:id/reset-password', resetUserPassword)
export default router
