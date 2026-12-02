import assert from 'node:assert/strict'
import test from 'node:test'
import { checkDraftUrl } from '../src/lib/draft-link.ts'
import { periodRange } from '../src/lib/period.ts'

test('UC-13 draft link check mirrors the backend rule', () => {
  assert.equal(checkDraftUrl('https://drive.google.com/file/d/1'), null)
  assert.equal(checkDraftUrl('https://www.canva.com/design/x'), null)
  assert.equal(checkDraftUrl('https://www.capcut.com/s/x'), null)
  assert.match(checkDraftUrl('http://drive.google.com/x'), /https/)
  assert.match(checkDraftUrl('https://example.com/x'), /Canva/)
  assert.match(checkDraftUrl(''), /wajib/)
  assert.match(checkDraftUrl('bukan url'), /tidak valid/)
})

test('report period ranges', () => {
  const now = new Date(2026, 11, 17, 10)
  const month = periodRange('month', undefined, now)
  assert.equal(new Date(month.from).getDate(), 1)
  assert.equal(new Date(month.to).getDate(), 31)
  const week = periodRange('week', undefined, now)
  assert.equal(new Date(week.from).getDay(), 1, 'week starts on Monday')
  const custom = periodRange('custom', { from: '2026-12-01', to: '2026-12-05' }, now)
  assert.deepEqual(custom, { from: '2026-12-01', to: '2026-12-05T23:59:59' })
})
