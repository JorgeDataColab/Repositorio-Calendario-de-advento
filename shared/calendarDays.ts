/**
 * Dias úteis, fins de semana e feriados nacionais de Portugal no advento de 2026.
 * Feriados nacionais em dezembro de 2026: 1 (Restauração da Independência),
 * 8 (Imaculada Conceição) — ambos à terça-feira — e 25 (Natal).
 * O dia 24 não é feriado nacional, mas é dia de férias no Data CoLAB (COMPANY_DAYS_OFF).
 */

/** Número de janelas do calendário: 1 a 24 de dezembro de 2026. */
export const ADVENT_DAYS = 24

/** Dias de férias dados pelo Data CoLAB (não são feriados nacionais). */
export const COMPANY_DAYS_OFF: Record<string, string> = {
  '2026-12-24': 'Dia de férias',
}

export const HOLIDAYS_PT: Record<string, string> = {
  '2026-11-01': 'Dia de Todos os Santos',
  '2026-12-01': 'Restauração da Independência',
  '2026-12-08': 'Imaculada Conceição',
  '2026-12-25': 'Natal',
  '2027-01-01': 'Ano Novo',
}

const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']
const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

export interface DayInfo {
  date: string
  weekday: string
  weekdayShort: string
  weekend: boolean
  holiday: string | null
  /** Dia de férias da empresa (ex.: 24 de dezembro) */
  dayOff: string | null
  /** Fim de semana, feriado ou dia de férias */
  nonWorking: boolean
  /** Etiqueta curta para as portas: «feriado», «férias», «sáb», «dom» — ou null */
  tag: string | null
  /** Descrição: «Feriado · …», «Dia de férias», «Fim de semana» — ou null */
  label: string | null
}

export function dayInfo(date: string): DayInfo {
  const [y, m, d] = date.split('-').map(Number)
  const wd = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()
  const weekend = wd === 0 || wd === 6
  const holiday = HOLIDAYS_PT[date] ?? null
  const dayOff = COMPANY_DAYS_OFF[date] ?? null
  const tag = holiday ? 'feriado' : dayOff ? 'férias' : weekend ? WEEKDAYS_SHORT[wd] : null
  const label = holiday ? `Feriado · ${holiday}` : dayOff ? dayOff : weekend ? 'Fim de semana' : null
  return {
    date,
    weekday: WEEKDAYS[wd],
    weekdayShort: WEEKDAYS_SHORT[wd],
    weekend,
    holiday,
    dayOff,
    nonWorking: weekend || Boolean(holiday) || Boolean(dayOff),
    tag,
    label,
  }
}

/** Informação da janela N do calendário (1–24 de dezembro de 2026). */
export const adventDayInfo = (day: number) => dayInfo(`2026-12-${String(day).padStart(2, '0')}`)

