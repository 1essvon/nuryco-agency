import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { connect } from 'node:net'
import test from 'node:test'
import { createGracefulShutdown } from '../utils/graceful-shutdown'

test('graceful shutdown closes HTTP and database connections once', async () => {
  const server = createServer((_request, response) => response.end('ok'))
  server.listen(0)
  await once(server, 'listening')

  let disconnectCalls = 0
  const exitCodes: number[] = []
  let resolveExit!: () => void
  const exited = new Promise<void>((resolve) => {
    resolveExit = resolve
  })
  const shutdown = createGracefulShutdown(
    server,
    async () => {
      disconnectCalls += 1
    },
    {
      timeoutMs: 1000,
      exit: (code) => {
        exitCodes.push(code)
        resolveExit()
      },
    },
  )

  shutdown('SIGTERM')
  shutdown('SIGINT')
  await exited

  assert.deepEqual(exitCodes, [0])
  assert.equal(disconnectCalls, 1)
  assert.equal(server.listening, false)
})

test('graceful shutdown closes lingering requests after its deadline', async () => {
  let resolveRequestStarted!: () => void
  const requestStarted = new Promise<void>((resolve) => {
    resolveRequestStarted = resolve
  })
  const server = createServer(() => resolveRequestStarted())
  server.listen(0)
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')

  const socket = connect(address.port, '127.0.0.1')
  await once(socket, 'connect')
  socket.write('GET / HTTP/1.1\r\nHost: localhost\r\n\r\n')
  await requestStarted

  let disconnectCalls = 0
  const exitCodes: number[] = []
  let resolveExit!: () => void
  const exited = new Promise<void>((resolve) => {
    resolveExit = resolve
  })
  const shutdown = createGracefulShutdown(
    server,
    async () => {
      disconnectCalls += 1
    },
    {
      timeoutMs: 20,
      exit: (code) => {
        exitCodes.push(code)
        resolveExit()
      },
    },
  )

  shutdown('SIGTERM')
  await exited
  socket.destroy()

  assert.deepEqual(exitCodes, [1])
  assert.equal(disconnectCalls, 1)
  assert.equal(server.listening, false)
})
