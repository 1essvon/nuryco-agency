import assert from 'node:assert/strict'
import test from 'node:test'
import {
  clearAuthToken,
  getAuthToken,
  hasAuthToken,
  replaceAuthToken,
  storeAuthToken,
} from '../src/services/token-storage.ts'

class MemoryStorage {
  #values = new Map()

  getItem(key) {
    return this.#values.get(key) ?? null
  }

  setItem(key, value) {
    this.#values.set(key, value)
  }

  removeItem(key) {
    this.#values.delete(key)
  }
}

test('remember me selects persistent storage; regular sessions select session storage', () => {
  const persistentStorage = new MemoryStorage()
  const sessionStorage = new MemoryStorage()

  storeAuthToken('persistent-token', true, persistentStorage, sessionStorage)
  assert.equal(persistentStorage.getItem('nuryco_token'), 'persistent-token')
  assert.equal(sessionStorage.getItem('nuryco_token'), null)

  storeAuthToken('session-token', false, persistentStorage, sessionStorage)
  assert.equal(persistentStorage.getItem('nuryco_token'), null)
  assert.equal(sessionStorage.getItem('nuryco_token'), 'session-token')
  assert.equal(getAuthToken(persistentStorage, sessionStorage), 'session-token')
  assert.equal(hasAuthToken(persistentStorage, sessionStorage), true)
})

test('token replacement preserves selected storage and logout clears both stores', () => {
  const persistentStorage = new MemoryStorage()
  const sessionStorage = new MemoryStorage()

  storeAuthToken('original', true, persistentStorage, sessionStorage)
  replaceAuthToken('replacement', persistentStorage, sessionStorage)
  assert.equal(persistentStorage.getItem('nuryco_token'), 'replacement')

  sessionStorage.setItem('nuryco_token', 'stale-session-token')
  clearAuthToken(persistentStorage, sessionStorage)
  assert.equal(hasAuthToken(persistentStorage, sessionStorage), false)
})
