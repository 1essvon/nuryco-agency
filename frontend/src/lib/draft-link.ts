const HOSTS = ['canva.com', 'canva.link', 'capcut.com', 'drive.google.com', 'docs.google.com']

/** Mirrors the backend UC-13 rule: HTTPS Canva/CapCut/Drive link. Returns an error or null. */
export function checkDraftUrl(value: string): string | null {
  if (!value.trim()) return 'Tautan draft wajib diisi'
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:') return 'Tautan harus diawali https://'
    const host = url.hostname.toLowerCase()
    if (!HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return 'Gunakan tautan Canva, CapCut, atau Google Drive'
    return null
  } catch {
    return 'Tautan tidak valid'
  }
}
