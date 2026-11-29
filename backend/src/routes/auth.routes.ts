
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import {
  login,
  updateProfile,
  changePassword,
} from '../controllers/auth.controller'
import { authenticateToken } from '../middleware/auth.middleware'
import prisma from '../config/prisma'

const router = Router()

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Terlalu banyak percobaan login. Silakan coba lagi dalam 15 menit.',
  },
})

router.post('/login', loginLimiter, login)
router.put('/profile', authenticateToken, updateProfile)
router.put('/change-password', authenticateToken, changePassword)


router.get('/me', authenticateToken, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        id: req.authUserId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    })

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'User not found or inactive',
      })
    }

    return res.status(200).json({
      success: true,
      data: user,
    })
  } catch (error) {
    console.error('Get profile error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve profile',
    })
  }
})

router.get('/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Auth module is running',
  })
})

export default router
