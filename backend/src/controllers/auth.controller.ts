
import type { Request, Response } from 'express'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import prisma from '../config/prisma'
import { loginSchema } from '../utils/auth.validation'
import {
  updateProfileSchema,
  changePasswordSchema,
} from '../utils/profile.validation'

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
        email: email.toLowerCase(),
      },
    })

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah',
      })
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Akun tidak aktif',
      })
    }

    const passwordMatch = await bcrypt.compare(
      password,
      user.password,
    )

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah',
      })
    }

    const secret = process.env.JWT_SECRET

    if (!secret) {
      throw new Error('JWT_SECRET is not configured')
    }

    const token = jwt.sign(
      {
        sub: user.id,
        role: user.role,
        tokenVersion: user.tokenVersion,
      },
      secret,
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
      data: { name: validation.data.name },
      select: {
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

    await prisma.user.update({
      where: { id: req.authUserId },
      data: {
        password: hashedPassword,
        tokenVersion: { increment: 1 },
      },
    })

    return res.status(200).json({
      success: true,
      message: 'Password berhasil diperbarui',
    })
  } catch (error) {
    console.error('Change password error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengubah password',
    })
  }
}
