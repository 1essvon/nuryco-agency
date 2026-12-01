import prisma from '../config/prisma'

/** UC-01: lock the account after this many consecutive failed logins. */
export const MAX_FAILED_LOGINS = 5
export const LOGIN_LOCK_DURATION_MS = 15 * 60 * 1000
export const LOGIN_LOCKED_MESSAGE =
  'Terlalu banyak percobaan login. Akun dikunci sementara selama 15 menit. Hubungi Founder bila butuh akses segera.'

export interface LockoutState {
  failedLoginAttempts?: number | null
  lockedUntil?: Date | null
}

export function isLocked(user: LockoutState, now = new Date()): boolean {
  return !!user.lockedUntil && user.lockedUntil.getTime() > now.getTime()
}

/**
 * Persist a failed attempt in the database so the counter is shared by every
 * serverless instance. Returns true when this attempt triggered the lock.
 */
export async function registerFailedLogin(userId: string, now = new Date()): Promise<boolean> {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { failedLoginAttempts: { increment: 1 } },
    select: { failedLoginAttempts: true },
  })

  if ((updated?.failedLoginAttempts ?? 0) >= MAX_FAILED_LOGINS) {
    await prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: new Date(now.getTime() + LOGIN_LOCK_DURATION_MS),
      },
    })
    return true
  }
  return false
}

export async function clearFailedLogins(userId: string, user: LockoutState): Promise<void> {
  if (!user.failedLoginAttempts && !user.lockedUntil) return
  await prisma.user.update({
    where: { id: userId },
    data: { failedLoginAttempts: 0, lockedUntil: null },
  })
}
