/** Minimal RFC 4180 CSV with formula-injection protection for spreadsheet apps. */
export function toCsv(rows: Array<Record<string, unknown>>, columns: Array<[key: string, header: string]>): string {
  const cell = (value: unknown): string => {
    let s = value === null || value === undefined ? '' : value instanceof Date ? value.toISOString() : String(value)
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [columns.map(([, h]) => cell(h)).join(',')]
  for (const row of rows) lines.push(columns.map(([k]) => cell(row[k])).join(','))
  return '﻿' + lines.join('\r\n') + '\r\n'
}
