import { validateJwtSecret } from '../utils/jwt-secret'

export type NodeEnvironment = 'development' | 'test' | 'production'

export interface RuntimeConfig {
  nodeEnv: NodeEnvironment
  port: number
  jwtExpiresIn: string
  corsOrigins: string[]
  trustedProxyHops: number
}

function isNodeEnvironment(value: string): value is NodeEnvironment {
  return value === 'development' || value === 'test' || value === 'production'
}

const durationUnitsInSeconds: Record<string, number> = {
  ms: 0.001,
  millisecond: 0.001,
  milliseconds: 0.001,
  s: 1,
  sec: 1,
  second: 1,
  seconds: 1,
  m: 60,
  min: 60,
  minute: 60,
  minutes: 60,
  h: 60 * 60,
  hr: 60 * 60,
  hour: 60 * 60,
  hours: 60 * 60,
  d: 24 * 60 * 60,
  day: 24 * 60 * 60,
  days: 24 * 60 * 60,
  w: 7 * 24 * 60 * 60,
  week: 7 * 24 * 60 * 60,
  weeks: 7 * 24 * 60 * 60,
  y: 365 * 24 * 60 * 60,
  year: 365 * 24 * 60 * 60,
  years: 365 * 24 * 60 * 60,
}

function validateDatabaseUrl(value: string | undefined): void {
  if (!value) {
    throw new Error('DATABASE_URL is required')
  }

  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL')
  }

  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname ||
    !url.pathname.slice(1)
  ) {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL')
  }

  const placeholders = ['host', 'user', 'password', 'database', 'placeholder']
  const components = [
    url.hostname,
    url.username,
    url.password,
    url.pathname.slice(1),
  ]
  if (components.some((part) => placeholders.includes(part.toLowerCase()))) {
    throw new Error('DATABASE_URL must not contain example placeholders')
  }
}

function validateJwtExpiresIn(value: string | undefined): string {
  const duration = value ?? '1d'
  const match = /^(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|sec|seconds?|m|min|minutes?|h|hr|hours?|d|days?|w|weeks?|y|years?)$/i.exec(
    duration.trim(),
  )

  if (!match) {
    throw new Error('JWT_EXPIRES_IN must be a positive duration such as 15m or 1d')
  }

  const amount = Number(match[1])
  const unit = match[2].toLowerCase()
  const normalizedUnit =
    unit.endsWith('s') && !['ms', 's', 'w', 'y'].includes(unit)
      ? unit.slice(0, -1)
      : unit
  const seconds = amount * durationUnitsInSeconds[normalizedUnit]

  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 365 * 24 * 60 * 60) {
    throw new Error('JWT_EXPIRES_IN must be between 1 second and 365 days')
  }

  return duration.trim()
}

export function getCorsOrigins(env: NodeJS.ProcessEnv): string[] {
  const isProduction = env.NODE_ENV === 'production'
  const configuredOrigins = env.CORS_ORIGINS
  const origins = configuredOrigins === undefined
    ? (isProduction ? [] : ['http://localhost:5173'])
    : configuredOrigins.split(',').map((origin) => origin.trim())

  if (origins.some((origin) => !origin)) {
    throw new Error('CORS_ORIGINS must contain only comma-separated origins')
  }
  if (isProduction && origins.length === 0) {
    throw new Error('CORS_ORIGINS is required in production')
  }

  const normalizedOrigins = origins.map((origin) => {
    let parsedOrigin: URL
    try {
      parsedOrigin = new URL(origin)
    } catch {
      throw new Error('CORS_ORIGINS must contain valid HTTP(S) origins only')
    }

    if (
      !['http:', 'https:'].includes(parsedOrigin.protocol) ||
      parsedOrigin.origin !== origin ||
      parsedOrigin.username ||
      parsedOrigin.password ||
      (isProduction && parsedOrigin.protocol !== 'https:')
    ) {
      throw new Error(
        isProduction
          ? 'Production CORS_ORIGINS must be exact HTTPS origins'
          : 'CORS_ORIGINS must be exact HTTP(S) origins',
      )
    }
    return parsedOrigin.origin
  })

  return [...new Set(normalizedOrigins)]
}

export function getTrustedProxyHops(
  value: string | undefined,
  nodeEnv: NodeEnvironment,
): number {
  if (value === undefined || value.trim() === '') {
    if (nodeEnv === 'production') {
      throw new Error('TRUST_PROXY_HOPS must be set to 1 in production')
    }
    return 0
  }

  if (!/^(0|[1-5])$/.test(value.trim())) {
    throw new Error('TRUST_PROXY_HOPS must be an integer between 0 and 5')
  }

  const hops = Number(value.trim())
  if (nodeEnv === 'production' && hops !== 1) {
    throw new Error('TRUST_PROXY_HOPS must be 1 in production')
  }

  return hops
}

export function readRuntimeConfig(env: NodeJS.ProcessEnv): RuntimeConfig {
  validateDatabaseUrl(env.DATABASE_URL)

  const configuredNodeEnv = env.NODE_ENV ?? 'development'
  if (!isNodeEnvironment(configuredNodeEnv)) {
    throw new Error('NODE_ENV must be development, test, or production')
  }
  const nodeEnv = configuredNodeEnv

  const secret = env.JWT_SECRET
  validateJwtSecret(secret, nodeEnv === 'production')

  const portText = env.PORT
  const port = portText === undefined ? 5000 : Number(portText)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535')
  }

  return {
    nodeEnv,
    port,
    jwtExpiresIn: validateJwtExpiresIn(env.JWT_EXPIRES_IN),
    corsOrigins: getCorsOrigins({ ...env, NODE_ENV: nodeEnv }),
    trustedProxyHops: getTrustedProxyHops(env.TRUST_PROXY_HOPS, nodeEnv),
  }
}
