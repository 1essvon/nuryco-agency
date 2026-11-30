
import 'dotenv/config'
import { createApp } from './app'
import { readRuntimeConfig } from './config/environment'
import prisma from './config/prisma'
import { createGracefulShutdown } from './utils/graceful-shutdown'

const config = readRuntimeConfig(process.env)
const app = createApp(config)
const server = app.listen(config.port)

server.once('listening', () => {
  console.log(`Nuryco API listening on port ${config.port}`)
})

server.once('error', (error: NodeJS.ErrnoException) => {
  console.error(`Nuryco API failed to start (${error.code ?? 'unknown error'})`)
  process.exit(1)
})

const shutdown = createGracefulShutdown(server, () => prisma.$disconnect())
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
