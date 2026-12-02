
import 'dotenv/config'
import app from './app'
import { readRuntimeConfig } from './config/environment'
import prisma from './config/prisma'
import { createGracefulShutdown } from './utils/graceful-shutdown'
import { runDeadlineNotifications } from './domain/deadline-runner'

const config = readRuntimeConfig(process.env)
const server = app.listen(config.port)

server.once('listening', () => {
  console.log(`Nuryco API listening on port ${config.port}`)
})

server.once('error', (error: NodeJS.ErrnoException) => {
  console.error(`Nuryco API failed to start (${error.code ?? 'unknown error'})`)
  process.exit(1)
})

// UC-10 locally / on a long-running host (Render): run the deadline
// notification job hourly. On Vercel the job is triggered by Vercel Cron.
let cronTimer: NodeJS.Timeout | undefined
if (process.env.ENABLE_LOCAL_CRON === 'true') {
  const run = () =>
    runDeadlineNotifications().catch((error) => console.error('Deadline notification run failed:', error))
  cronTimer = setInterval(run, 60 * 60 * 1000)
  cronTimer.unref()
  void run()
}

const shutdown = createGracefulShutdown(server, () => {
  if (cronTimer) clearInterval(cronTimer)
  return prisma.$disconnect()
})
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
