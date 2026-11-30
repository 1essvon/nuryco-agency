import type { Server } from 'node:http'

interface ShutdownOptions {
  timeoutMs?: number
  exit?: (code: number) => void
}

export function createGracefulShutdown(
  server: Server,
  disconnect: () => Promise<unknown>,
  options: ShutdownOptions = {},
): (signal: string) => void {
  const timeoutMs = options.timeoutMs ?? 10_000
  const exit = options.exit ?? ((code) => process.exit(code))
  let shuttingDown = false
  let exited = false
  let disconnectPromise: Promise<unknown> | undefined

  const disconnectOnce = () => {
    disconnectPromise ??= Promise.resolve().then(disconnect)
    return disconnectPromise
  }

  return (signal) => {
    if (shuttingDown) return
    shuttingDown = true
    console.info(`Received ${signal}; shutting down`)

    const timeout = setTimeout(() => {
      if (exited) return
      console.error('Graceful shutdown timed out; closing active connections')
      server.closeAllConnections()
      exited = true
      void disconnectOnce().catch(() => {
        console.error('Database disconnect failed during forced shutdown')
      })
      exit(1)
    }, timeoutMs)

    server.close(async (error) => {
      if (exited) return
      try {
        await disconnectOnce()
        clearTimeout(timeout)
        if (error) {
          console.error('HTTP server failed to close cleanly')
          exited = true
          exit(1)
          return
        }
        console.info('HTTP server and database connections closed')
        exited = true
        exit(0)
      } catch {
        clearTimeout(timeout)
        console.error('Database disconnect failed during shutdown')
        exited = true
        exit(1)
      }
    })
  }
}
