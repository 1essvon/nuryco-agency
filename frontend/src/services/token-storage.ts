type TokenStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const TOKEN_KEY = 'nuryco_token'

export function storeAuthToken(
  token: string,
  rememberMe: boolean,
  persistentStorage: TokenStorage = localStorage,
  sessionStorage: TokenStorage = window.sessionStorage,
): void {
  clearAuthToken(persistentStorage, sessionStorage)
  const storage = rememberMe ? persistentStorage : sessionStorage
  storage.setItem(TOKEN_KEY, token)
}

export function replaceAuthToken(
  token: string,
  persistentStorage: TokenStorage = localStorage,
  sessionStorage: TokenStorage = window.sessionStorage,
): void {
  const rememberMe = persistentStorage.getItem(TOKEN_KEY) !== null
  storeAuthToken(token, rememberMe, persistentStorage, sessionStorage)
}

export function getAuthToken(
  persistentStorage: TokenStorage = localStorage,
  sessionStorage: TokenStorage = window.sessionStorage,
): string | null {
  return (
    persistentStorage.getItem(TOKEN_KEY) ??
    sessionStorage.getItem(TOKEN_KEY)
  )
}

export function hasAuthToken(
  persistentStorage: TokenStorage = localStorage,
  sessionStorage: TokenStorage = window.sessionStorage,
): boolean {
  return getAuthToken(persistentStorage, sessionStorage) !== null
}

export function clearAuthToken(
  persistentStorage: TokenStorage = localStorage,
  sessionStorage: TokenStorage = window.sessionStorage,
): void {
  persistentStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(TOKEN_KEY)
}
