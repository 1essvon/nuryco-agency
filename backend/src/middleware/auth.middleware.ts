
import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import prisma from '../config/prisma'

export async function authenticateToken(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization

  const token = authHeader?.startsWith('Bearer ')
    ? authHeader.substring(7)
    : null

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Authentication token required',
    })
  }

  const secret = process.env.JWT_SECRET

  if (!secret) {
    return res.status(500).json({
      success: false,
      message: 'JWT_SECRET is not configured',
    })
  }

  try {
    const decoded = jwt.verify(token, secret)

    if (typeof decoded === 'string' || !decoded.sub) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token',
      })
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: { isActive: true, tokenVersion: true },
    })

    if (!user || !user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Account is inactive or unavailable',
      })
    }

    if (decoded.tokenVersion !== user.tokenVersion) {
      return res.status(401).json({
        success: false,
        message: 'Session expired. Please login again.',
      })
    }

    req.authUserId = decoded.sub
    next()
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired token',
      })
    }

    console.error('Authentication error:', error)

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    })
  }
}

export function authorizeRoles(...allowedRoles: string[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.authUserId) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required',
        })
      }

      const user = await prisma.user.findUnique({
        where: { id: req.authUserId },
        select: { role: true, isActive: true },
      })

      if (!user || !user.isActive) {
        return res.status(403).json({
          success: false,
          message: 'Account is inactive or unavailable',
        })
      }

      if (!allowedRoles.includes(user.role)) {
        return res.status(403).json({
          success: false,
          message: 'Anda tidak memiliki akses',
        })
      }

      next()
    } catch (error) {
      console.error('Authorization error:', error)

      return res.status(500).json({
        success: false,
        message: 'Internal server error',
      })
    }
  }
}
