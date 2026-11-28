import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import prisma from './config/prisma'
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

const app = express()

// Security
app.use(helmet())

// CORS: allow frontend development server
app.use(
  cors({
    origin: 'http://localhost:5173',
  }),
)

// Parse JSON request bodies
app.use(express.json())

// API Routes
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

// Health check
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

export default app