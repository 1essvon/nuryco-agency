import { timingSafeEqual } from 'node:crypto'
import { Router } from 'express'
import { runDeadlineNotifications } from '../domain/deadline-runner'

const router = Router()

function authorized(header: string | undefined): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 16) return false
  const expected = Buffer.from(`Bearer ${secret}`)
  const got = Buffer.from(header ?? '')
  return got.length === expected.length && timingSafeEqual(got, expected)
}

/** Vercel Cron calls this with `Authorization: Bearer $CRON_SECRET`. */
router.get('/deadline-notifications', async (req, res) => {
  if (!authorized(req.get('authorization'))) {
    return res.status(401).json({ success: false, message: 'Unauthorized' })
  }
  try {
    const result = await runDeadlineNotifications()
    return res.json({ success: true, data: result })
  } catch (error) {
    console.error('Deadline notification run failed:', error)
    return res.status(500).json({ success: false, message: 'Gagal menjalankan notifikasi tenggat' })
  }
})

export default router
