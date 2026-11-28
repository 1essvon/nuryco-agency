
import type { Request, Response } from 'express'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import prisma from '../config/prisma'
import { loginSchema } from '../utils/auth.validation'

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
