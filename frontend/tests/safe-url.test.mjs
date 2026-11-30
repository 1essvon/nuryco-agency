import assert from 'node:assert/strict'
import test from 'node:test'
import { getSafeExternalUrl } from '../src/lib/safe-url.ts'

test('safe external URL accepts HTTP(S) and rejects unsafe or malformed values', () => {
  assert.equal(
    getSafeExternalUrl('https://example.com/result'),
    'https://example.com/result',
  )
  assert.equal(getSafeExternalUrl('http://example.com'), 'http://example.com/')
  assert.equal(getSafeExternalUrl('javascript:alert(1)'), null)
  assert.equal(getSafeExternalUrl('https://user:pass@example.com'), null)
  assert.equal(getSafeExternalUrl('not a url'), null)
  assert.equal(getSafeExternalUrl(null), null)
})
