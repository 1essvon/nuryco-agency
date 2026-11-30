import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import test from 'node:test'
import type { AddressInfo } from 'node:net'
import { getCorsOrigins, getTrustedProxyHops, readRuntimeConfig } from '../config/environment'
import { createApp } from '../app'

const validEnvironment: NodeJS.ProcessEnv = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://test:test@localhost:5432/test?schema=public',
  JWT_SECRET: 'development-test-secret-long-enough-to-use',
}

test('startup configuration rejects missing JWT secret and malformed database URL', () => {
  assert.throws(
    () => readRuntimeConfig({ ...validEnvironment, JWT_SECRET: undefined }),
    /JWT_SECRET is required/,
  )
  assert.throws(
    () => readRuntimeConfig({ ...validEnvironment, DATABASE_URL: 'not-a-database-url' }),
    /DATABASE_URL must be a valid PostgreSQL connection URL/,
  )
})

test('production rejects insecure JWT secrets and requires exact HTTPS CORS origins', () => {
  const productionEnvironment = {
    ...validEnvironment,
    NODE_ENV: 'production',
    CORS_ORIGINS: 'https://app.example.com',
  }
  assert.throws(
    () =>
      readRuntimeConfig({
        ...productionEnvironment,
        JWT_SECRET: 'change-me-this-is-not-a-real-secret-value',
      }),
    /placeholder or insecure default/,
  )
  assert.throws(
    () =>
      readRuntimeConfig({
        ...productionEnvironment,
        JWT_SECRET: 'n8ZqP4vL2mR7xC9wT5kF3yH6aJ1uB8dQ',
        CORS_ORIGINS: 'https://app.example.com,https://admin.example.com/path',
      }),
    /exact HTTPS origins/,
  )
  assert.throws(
    () =>
      readRuntimeConfig({
        ...productionEnvironment,
        JWT_SECRET: 'n8ZqP4vL2mR7xC9wT5kF3yH6aJ1uB8dQ',
        CORS_ORIGINS: 'http://app.example.com',
      }),
    /exact HTTPS origins/,
  )
})

test('startup configuration rejects invalid ports and JWT expiration durations', () => {
  assert.throws(
    () => readRuntimeConfig({ ...validEnvironment, PORT: '65536' }),
    /PORT must be an integer/,
  )
  assert.throws(
    () => readRuntimeConfig({ ...validEnvironment, PORT: 'not-a-port' }),
    /PORT must be an integer/,
  )
  assert.throws(
    () => readRuntimeConfig({ ...validEnvironment, JWT_EXPIRES_IN: 'forever' }),
    /JWT_EXPIRES_IN must be a positive duration/,
  )
  assert.equal(
    readRuntimeConfig({ ...validEnvironment, JWT_EXPIRES_IN: '15m' }).jwtExpiresIn,
    '15m',
  )
})

test('CORS and trusted proxy configuration reject wildcard and unsafe hop counts', () => {
  assert.throws(
    () => getCorsOrigins({ NODE_ENV: 'production', CORS_ORIGINS: '*' }),
    /valid HTTP\(S\) origins only/,
  )
  assert.throws(
    () => getCorsOrigins({ NODE_ENV: 'production' }),
    /CORS_ORIGINS is required/,
  )
  assert.equal(getTrustedProxyHops(undefined, 'development'), 0)
  assert.equal(getTrustedProxyHops('1', 'production'), 1)
  assert.throws(
    () => getTrustedProxyHops(undefined, 'production'),
    /must be set to 1 in production/,
  )
  assert.throws(
    () => getTrustedProxyHops('0', 'production'),
    /must be 1 in production/,
  )
  assert.throws(
    () => getTrustedProxyHops('true', 'development'),
    /integer between 0 and 5/,
  )
  assert.throws(
    () => getTrustedProxyHops('6', 'development'),
    /integer between 0 and 5/,
  )
  assert.throws(
    () =>
      readRuntimeConfig({
        ...validEnvironment,
        NODE_ENV: 'production',
        JWT_SECRET: 'n8ZqP4vL2mR7xC9wT5kF3yH6aJ1uB8dQ',
        CORS_ORIGINS: 'https://app.example.com',
      }),
    /TRUST_PROXY_HOPS must be set to 1 in production/,
  )
})

test('Render single-hop trust resolves the client IP from the nearest forwarded address', async (t) => {
  const config = readRuntimeConfig({
    ...validEnvironment,
    NODE_ENV: 'production',
    JWT_SECRET: 'n8ZqP4vL2mR7xC9wT5kF3yH6aJ1uB8dQ',
    CORS_ORIGINS: 'https://app.example.com',
    TRUST_PROXY_HOPS: '1',
  })
  const configuredApp = createApp(config)
  assert.equal(configuredApp.get('trust proxy'), 1)

  const app = express()
  app.set('trust proxy', config.trustedProxyHops)
  app.get('/client-ip', (req, res) => res.status(200).send(req.ip))
  const server = app.listen(0)
  t.after(async () => {
    server.close()
    await once(server, 'close')
  })
  await once(server, 'listening')
  const address = server.address() as AddressInfo
  const response = await fetch(`http://127.0.0.1:${address.port}/client-ip`, {
    headers: { 'X-Forwarded-For': '192.0.2.123, 198.51.100.27' },
  })

  assert.equal(response.status, 200)
  assert.equal(await response.text(), '198.51.100.27')
})

test('local proxy default ignores client-supplied forwarded addresses', async (t) => {
  const app = express()
  app.set('trust proxy', getTrustedProxyHops(undefined, 'development'))
  app.get('/client-ip', (req, res) => res.status(200).send(req.ip))
  const server = app.listen(0)
  t.after(async () => {
    server.close()
    await once(server, 'close')
  })
  await once(server, 'listening')

  const address = server.address() as AddressInfo
  const response = await fetch(`http://127.0.0.1:${address.port}/client-ip`, {
    headers: { 'X-Forwarded-For': '203.0.113.200' },
  })

  assert.equal(response.status, 200)
  assert.ok((await response.text()).endsWith('127.0.0.1'))
})

test('configured CORS rejects an unlisted origin and allows an explicit origin', async (t) => {
  const app = createApp({
    corsOrigins: ['https://app.example.com'],
    trustedProxyHops: 0,
  })
  const server = app.listen(0)
  t.after(async () => {
    server.close()
    await once(server, 'close')
  })
  await once(server, 'listening')
  const address = server.address() as AddressInfo
  const baseUrl = `http://127.0.0.1:${address.port}`

  const denied = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://unlisted.example.com' },
  })
  assert.equal(denied.status, 403)

  const allowed = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://app.example.com' },
  })
  assert.equal(allowed.status, 200)
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://app.example.com')
})
