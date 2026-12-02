/**
 * Utilitários de calendário do lado do browser.
 * Quem decide se uma janela está desbloqueada é o servidor (ver server/lib/time.ts);
 * aqui fica apenas a contagem decrescente e a disposição da grelha.
 */

export const YEAR = 2026
export { ADVENT_DAYS as TOTAL_DAYS } from '../../shared/calendarDays'

export type { DoorState } from '../../shared/types'

/** Dias inteiros até 25 de dezembro (0 no próprio dia ou depois). */
/**
 * Dias que faltam até 24 de dezembro (a última janela e a consoada), a partir da data
 * do SERVIDOR («AAAA-MM-DD», hora de Lisboa). Nunca usa o relógio do computador:
 * quem adiantar a data no portátil não vê uma contagem diferente.
 */
export function daysUntilDay24(serverToday: string): number {
  const [y, m, d] = serverToday.split('-').map(Number)
  const diff = (Date.UTC(YEAR, 11, 24) - Date.UTC(y, m - 1, d)) / 86_400_000
  return Math.max(0, Math.round(diff))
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
  { day: 6, span: 'wide' },
  { day: 22, span: 'single' },
  { day: 3, span: 'single' },
  { day: 12, span: 'tall' },
  { day: 18, span: 'single' },
  { day: 8, span: 'wide' },
  { day: 16, span: 'single' },
  { day: 5, span: 'tall' },
  { day: 23, span: 'single' },
  { day: 10, span: 'wide' },
  { day: 14, span: 'single' },
  { day: 20, span: 'single' },
]

