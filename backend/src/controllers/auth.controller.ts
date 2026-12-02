
import type { Request, Response } from 'express'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import prisma from '../config/prisma'
import { loginSchema } from '../utils/auth.validation'
import {
  updateProfileSchema,
  changePasswordSchema,
} from '../utils/profile.validation'
import { getJwtSecret } from '../utils/jwt-secret'
import {
  clearFailedLogins,
  isLocked,
  LOGIN_LOCKED_MESSAGE,
  registerFailedLogin,
} from '../utils/login-lockout'

export async function login(req: Request, res: Response) {
  const validation = loginSchema.safeParse(req.body)

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: validation.error.flatten().fieldErrors,
    })
  }

  const { email, password } = validation.data

  try {
    const user = await prisma.user.findUnique({
      where: {
        email,
      },
    })

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah',
      })
    }

    if (isLocked(user)) {
      return res.status(429).json({
        success: false,
        message: LOGIN_LOCKED_MESSAGE,
      })
    }

    const passwordMatch = await bcrypt.compare(
      password,
      user.password,
    )

    if (!passwordMatch) {
      await registerFailedLogin(user.id)
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah',
      })
    }

    await clearFailedLogins(user.id, user)

    // Only reveal the inactive state once the password has been proven.
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Akun Anda nonaktif. Hubungi Founder untuk mengaktifkan kembali.',
      })
    }

    const token = jwt.sign(
      {
        sub: user.id,
        role: user.role,
        tokenVersion: user.tokenVersion,
      },
      getJwtSecret(),
      {
        expiresIn: (process.env.JWT_EXPIRES_IN || '1d') as jwt.SignOptions['expiresIn'],
      },
    )

    return res.status(200).json({
      success: true,
      message: 'Login berhasil',
      data: {
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    })
  } catch (error) {
    console.error('Login error:', error)

    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan pada server',
    })
  }
}

export async function updateProfile(req: Request, res: Response) {
  const validation = updateProfileSchema.safeParse(req.body)

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: validation.error.flatten().fieldErrors,
    })
  }

  try {
    const user = await prisma.user.update({
      where: { id: req.authUserId },
      data: {
        name: validation.data.name,
        ...(validation.data.phone !== undefined && { phone: validation.data.phone || null }),
      },
      select: {
        phone: true,
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        updatedAt: true,
      },
    })

    return res.status(200).json({
      success: true,
      message: 'Profil berhasil diperbarui',
      data: user,
    })
  } catch (error) {
    console.error('Update profile error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui profil',
    })
  }
}

export async function changePassword(req: Request, res: Response) {
  const validation = changePasswordSchema.safeParse(req.body)

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: validation.error.flatten().fieldErrors,
    })
  }

  const { currentPassword, newPassword } = validation.data

  try {
    const user = await prisma.user.findUnique({
      where: { id: req.authUserId },
    })

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User tidak ditemukan',
      })
    }

    const passwordMatch = await bcrypt.compare(
      currentPassword,
      user.password,
    )

    if (!passwordMatch) {
      return res.status(400).json({
        success: false,
        message: 'Password lama tidak sesuai',
      })
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10)

    const updatedUser = await prisma.user.update({
      where: { id: req.authUserId },
      data: {
        password: hashedPassword,
        tokenVersion: { increment: 1 },
      },
      select: {
        id: true,
        role: true,
        tokenVersion: true,
      },
    })

    const token = jwt.sign(
      {
        sub: updatedUser.id,
        role: updatedUser.role,
        tokenVersion: updatedUser.tokenVersion,
      },
      getJwtSecret(),
      {
        expiresIn: (process.env.JWT_EXPIRES_IN || '1d') as jwt.SignOptions['expiresIn'],
      },
    )

    return res.status(200).json({
      success: true,
      message: 'Password berhasil diperbarui',
      data: { token },
    })
  } catch (error) {
    console.error('Change password error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengubah password',
    })
  }
}

export async function logout(req: Request, res: Response) {
  try {
    await prisma.user.update({
      where: { id: req.authUserId },
      data: { tokenVersion: { increment: 1 } },
      select: { id: true },
    })

    return res.status(200).json({
      success: true,
      message: 'Logout berhasil',
    })
  } catch (error) {
    console.error('Logout error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengakhiri sesi',
    })
  }
}
