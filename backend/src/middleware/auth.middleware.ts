
import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'

export function authenticateToken(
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

    req.authUserId = decoded.sub
    next()
  } catch {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token',
    })
  }
}
