export function validateJwtSecret(
  secret: string | undefined,
  production = false,
): asserts secret is string {
  if (!secret) {
    throw new Error('JWT_SECRET is required')
  }
  if (Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must contain at least 32 bytes')
  }

  if (
    production &&
    (/^(.)\1+$/.test(secret) ||
      /(change[\s_-]?me|replace|placeholder|example|sample|insecure|default|secret)/i.test(
        secret,
      ))
  ) {
    throw new Error('JWT_SECRET must not be a placeholder or insecure default in production')
  }
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET
  validateJwtSecret(secret, process.env.NODE_ENV === 'production')

  return secret
}
