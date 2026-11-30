/** Formatação de datas em português (pt-PT). */

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

const parse = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12))
}

/** 2026-12-07 → «7 dez» */
export const shortDate = (date: string) => {
  const d = parse(date)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

/** 2026-12-07 → «seg, 7 dez 2026» */
export const longDate = (date: string) => {
  const d = parse(date)
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

export const weekday = (date: string) => WEEKDAYS[parse(date).getUTCDay()]

/** «16:48:10» → «16:48» */
export const hm = (time: string | null) => (time ? time.slice(0, 5) : '—')

export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

/** Palavra-passe aleatória forte (para o administrador entregar ao utilizador). */
export function generatePassword(): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(14))
  let p = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')
  if (!/\d/.test(p)) p = p.slice(0, -1) + '7'
  return `${p.slice(0, 5)}-${p.slice(5, 10)}-${p.slice(10)}`
}
