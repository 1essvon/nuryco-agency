
import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import type { UserRole } from '@prisma/client'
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
      select: { id: true, role: true, isActive: true, tokenVersion: true },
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
    req.authUser = {
      id: decoded.sub,
      role: user.role,
      isActive: user.isActive,
      tokenVersion: user.tokenVersion,
    }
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

/**
 * Role guard. Relies on the user loaded once by `authenticateToken`
 * (`req.authUser`), so no extra database query is made per request.
 */
export function authorizeRoles(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.authUser

    if (!req.authUserId || !user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
    }

    if (!user.isActive) {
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
  }
}
