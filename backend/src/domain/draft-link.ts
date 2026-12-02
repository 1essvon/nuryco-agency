/** UC-13: drafts are shared as Canva, CapCut or Google Drive links. */
export const DRAFT_LINK_HOSTS = [
  'canva.com',
  'canva.link',
  'capcut.com',
  'drive.google.com',
  'docs.google.com',
]

export type DraftLinkCheck = { ok: true; url: string } | { ok: false; message: string }

export function checkDraftLink(raw: unknown): DraftLinkCheck {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: false, message: 'Link hasil pekerjaan wajib diisi' }
  const value = raw.trim()
  if (value.length > 2048) return { ok: false, message: 'Link submission maksimal 2048 karakter' }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return { ok: false, message: 'Link submission tidak valid' }
  }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) {
    return { ok: false, message: 'Link submission harus menggunakan URL HTTPS yang valid' }
  }
  const host = url.hostname.toLowerCase()
  const allowed = DRAFT_LINK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
  if (!allowed) {
    return { ok: false, message: 'Gunakan tautan Canva, CapCut, atau Google Drive' }
  }
  return { ok: true, url: url.toString() }
}
