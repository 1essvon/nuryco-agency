
import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import prisma from '../config/prisma'
import { authenticatedUserRateLimit } from '../utils/authenticated-rate-limit'
import { getJwtSecret } from '../utils/jwt-secret'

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

  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    })

    if (
      typeof decoded === 'string' ||
      typeof decoded.sub !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(decoded.sub) ||
      typeof decoded.tokenVersion !== 'number' ||
      !Number.isInteger(decoded.tokenVersion) ||
      decoded.tokenVersion < 0
    ) {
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
      return res.status(401).json({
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
    return authenticatedUserRateLimit(req, res, next)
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
        return res.status(401).json({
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
