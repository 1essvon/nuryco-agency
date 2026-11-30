import assert from 'node:assert/strict'
import test from 'node:test'
import { emailSchema, loginSchema } from '../utils/auth.validation'
import {
  changePasswordSchema,
  updateProfileSchema,
} from '../utils/profile.validation'
import { getJwtSecret } from '../utils/jwt-secret'

test('auth and profile validation rejects malformed or unsafe-sized input', () => {
  assert.equal(
    loginSchema.safeParse({ email: 'person@example.com', password: 'valid' }).success,
    true,
  )
  assert.equal(emailSchema.safeParse('person@example.com').success, true)
  assert.equal(emailSchema.safeParse('not-an-email').success, false)
  assert.equal(
    loginSchema.safeParse({ email: 'invalid', password: 'valid' }).success,
    false,
  )
  assert.equal(
    loginSchema.safeParse({ email: 'person@example.com', password: '' }).success,
    false,
  )
  assert.equal(
    loginSchema.safeParse({ email: 'person@example.com', password: 'a'.repeat(73) }).success,
    false,
  )
  assert.equal(
    updateProfileSchema.safeParse({ name: 'A' }).success,
    false,
  )
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'old-password',
      newPassword: 'new-password',
      confirmPassword: 'different-password',
    }).success,
    false,
  )
})

test('JWT secrets shorter than 32 bytes are rejected', () => {
  const originalSecret = process.env.JWT_SECRET

  try {
    process.env.JWT_SECRET = 'too-short'
    assert.throws(() => getJwtSecret(), /at least 32 bytes/)
    process.env.JWT_SECRET = 'a'.repeat(32)
    assert.equal(getJwtSecret(), 'a'.repeat(32))
  } finally {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET
    } else {
      process.env.JWT_SECRET = originalSecret
    }
  }
})
