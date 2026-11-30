import { config } from '../config.ts'
import { ADVENT_DAYS } from '../../shared/calendarDays.ts'

/**
 * Datas no fuso horário da aplicação (APP_TZ, por omissão Europe/Lisbon),
 * independentemente do fuso do servidor onde a app corre.
 */

export const ADVENT_YEAR = 2026

export function now(): Date {
  return config.fakeNow ? new Date(config.fakeNow) : new Date()
}

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: config.timeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

export function localParts(d: Date = now()) {
  const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]))
  const date = `${parts.year}-${parts.month}-${parts.day}`
  const time = `${parts.hour}:${parts.minute}:${parts.second}`
  return { date, time, adventDay: adventDayFor(date) }
}

/** 1–24 se a data for entre 1 e 24 de dezembro de 2026, senão null. */
export function adventDayFor(date: string): number | null {
  const [y, m, d] = date.split('-').map(Number)
  return y === ADVENT_YEAR && m === 12 && d >= 1 && d <= ADVENT_DAYS ? d : null
}

/**
 * Data (AAAA-MM-DD, fuso da app) em que cada janela abre, à meia-noite.
 * O dia 1 abre antecipadamente a 30 de novembro (DAY1_UNLOCK_DATE); os
 * restantes abrem no próprio dia de dezembro.
 */
export function unlockDateFor(day: number): string {
  if (day === 1) return config.day1UnlockDate
  return `${ADVENT_YEAR}-12-${String(day).padStart(2, '0')}`
}

/** Um colaborador só abre as janelas cuja data de abertura já chegou. */
export function isDayUnlocked(day: number, today: string): boolean {
  return today >= unlockDateFor(day)
}

/** Lista de datas AAAA-MM-DD entre from e to (inclusive). */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = []
  const d = new Date(`${from}T12:00:00Z`)
  const end = new Date(`${to}T12:00:00Z`)
  while (d <= end && out.length < 400) {
    out.push(d.toISOString().slice(0, 10))
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
