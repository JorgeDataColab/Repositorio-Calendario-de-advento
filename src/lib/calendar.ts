/**
 * Utilitários de calendário do lado do browser.
 * Quem decide se uma janela está desbloqueada é o servidor (ver server/lib/time.ts);
 * aqui fica apenas a contagem decrescente e a disposição da grelha.
 */

export const YEAR = 2026
export { ADVENT_DAYS as TOTAL_DAYS } from '../../shared/calendarDays'

export type { DoorState } from '../../shared/types'

/** Dias inteiros até 25 de dezembro (0 no próprio dia ou depois). */
export function daysUntilChristmas(now: Date): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const xmas = new Date(YEAR, 11, 25)
  return Math.max(0, Math.round((xmas.getTime() - today.getTime()) / 86_400_000))
}

/** «7 de dezembro» */
export function formatUnlock(day: number): string {
  return `${day} de dezembro`
}

/**
 * Ordem das portas na grelha. Como nos calendários de papel, os números
 * aparecem baralhados — encontrar a porta do dia faz parte do jogo.
 * `span` define portas largas (wide), altas (tall) ou a grande porta final.
 */
export type Span = 'single' | 'wide' | 'tall' | 'big'

export const LAYOUT: { day: number; span: Span }[] = [
  { day: 7, span: 'single' },
  { day: 15, span: 'wide' },
  { day: 2, span: 'single' },
  { day: 19, span: 'tall' },
  { day: 11, span: 'single' },
  { day: 24, span: 'big' },
  { day: 4, span: 'single' },
  { day: 21, span: 'single' },
  { day: 9, span: 'wide' },
  { day: 1, span: 'tall' },
  { day: 17, span: 'single' },
  { day: 13, span: 'single' },
  { day: 25, span: 'single' },
  { day: 6, span: 'wide' },
  { day: 22, span: 'single' },
  { day: 3, span: 'single' },
  { day: 12, span: 'single' },
  { day: 18, span: 'single' },
  { day: 8, span: 'single' },
  { day: 26, span: 'single' },
  { day: 16, span: 'single' },
  { day: 5, span: 'tall' },
  { day: 23, span: 'single' },
  { day: 10, span: 'wide' },
  { day: 14, span: 'single' },
  { day: 20, span: 'single' },
]
