import express from 'express'
import type {} from './types/express'
import cors from 'cors'
import helmet from 'helmet'
import prisma from './config/prisma'
import {
  getCorsOrigins,
  getTrustedProxyHops,
  type RuntimeConfig,
} from './config/environment'
import authRoutes from './routes/auth.routes'
import dashboardRoutes from './routes/dashboard.routes'
import monitoringRoutes from './routes/monitoring.routes'
import briefRoutes from './routes/brief.routes'
import projectRoutes from './routes/project.routes'
import clientRoutes from './routes/client.routes'
import freelancerRoutes from './routes/freelancer.routes'
import taskRoutes from './routes/task.routes'
import reviewRoutes from './routes/review.routes'
import freelancerPortalRoutes from './routes/freelancer-portal.routes'
import userRoutes from './routes/user.routes'
import staffRoutes from './routes/staff.routes'
import settingsRoutes from './routes/settings.routes'
import notificationRoutes from './routes/notification.routes'
import escalationRoutes from './routes/escalation.routes'
import calendarRoutes from './routes/calendar.routes'
import assetRoutes from './routes/asset.routes'
import cronRoutes from './routes/cron.routes'
import { payrollRouter, reportRouter } from './routes/report.routes'

type AppSecurityConfig = Pick<RuntimeConfig, 'corsOrigins' | 'trustedProxyHops'>

export function createApp(config: AppSecurityConfig): express.Express {
  const app = express()
  app.set('trust proxy', config.trustedProxyHops)

  app.use(helmet())

  app.use((req, res, next) => {
    const origin = req.get('Origin')
    if (origin && !config.corsOrigins.includes(origin)) {
      return res.status(403).json({
        success: false,
        message: 'Origin tidak diizinkan',
      })
    }
    next()
  })
  app.use(cors({ origin: config.corsOrigins }))

  app.use(express.json({ limit: '100kb' }))

  app.use('/api', (req, res, next) => {
    const bodyOptional =
      req.method === 'POST' &&
      req.originalUrl.split('?')[0] === '/api/auth/logout'

    if (
      !bodyOptional &&
      ['POST', 'PUT', 'PATCH'].includes(req.method) &&
      (typeof req.body !== 'object' || req.body === null || Array.isArray(req.body))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Body request harus berupa objek JSON',
      })
    }

    next()
  })

  app.use('/api/auth', authRoutes)
  app.use('/api/dashboard', dashboardRoutes)
  app.use('/api/monitoring', monitoringRoutes)
  app.use('/api/briefs', briefRoutes)
  app.use('/api/projects', projectRoutes)
  app.use('/api/clients', clientRoutes)
  app.use('/api/freelancers', freelancerRoutes)
  app.use('/api/tasks', taskRoutes)
  app.use('/api/reviews', reviewRoutes)
  app.use('/api/freelancer-portal', freelancerPortalRoutes)
  app.use('/api/users', userRoutes)
  app.use('/api/staff', staffRoutes)
  app.use('/api/settings', settingsRoutes)
  app.use('/api/notifications', notificationRoutes)
  app.use('/api/escalations', escalationRoutes)
  app.use('/api/calendar', calendarRoutes)
  app.use('/api/assets', assetRoutes)
  app.use('/api/reports', reportRouter)
  app.use('/api/payroll', payrollRouter)
  app.use('/api/cron', cronRoutes)

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      success: true,
      message: 'Nuryco API is running',
      timestamp: new Date().toISOString(),
    })
  })

  app.get('/api/health/db', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`

      res.status(200).json({
        success: true,
        message: 'Database connection successful',
        database: 'PostgreSQL',
      })
    } catch (error) {
      console.error('Database connection failed:', error)

      res.status(500).json({
        success: false,
        message: 'Database connection failed',
      })
    }
  })

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      message: 'Endpoint tidak ditemukan',
    })
  })

  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      if (
        typeof error === 'object' &&
        error !== null &&
        'type' in error &&
        error.type === 'entity.parse.failed'
      ) {
        return res.status(400).json({
          success: false,
          message: 'Format request tidak valid',
        })
      }

      console.error('Unhandled application error:', error)

      return res.status(500).json({
        success: false,
        message: 'Terjadi kesalahan pada server',
      })
    },
  )

  return app
}

const app = createApp({
  corsOrigins: getCorsOrigins(process.env),
  trustedProxyHops: getTrustedProxyHops(
    process.env.TRUST_PROXY_HOPS,
    process.env.NODE_ENV === 'production' ? 'production' : 'development',
  ),
})
export default app