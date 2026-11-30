/**
 * Tipos partilhados entre o servidor (API) e o browser.
 */

export type Category =
  | 'humor'
  | 'pausa'
  | 'criatividade'
  | 'desafio'
  | 'curiosidade'
  | 'desejo'
  | 'recompensa'
  | 'boasvindas'
  | 'natal'
  | 'encontro'

export interface Surprise {
  day: number
  category: Category
  title: string
  message: string
  extra?: { label: string; text: string }
  /** Nota final opcional (ex.: «P.s. …») */
  ps?: string
}

export const CATEGORY_LABEL: Record<Category, string> = {
  humor: 'Humor de escritório',
  pausa: 'Pausa & bem-estar',
  criatividade: 'Criatividade',
  desafio: 'Pequeno desafio',
  curiosidade: 'Curiosidade natalícia',
  desejo: 'Para 2027',
  recompensa: 'Recompensa',
  boasvindas: 'Boas-vindas',
  natal: 'Feliz Natal',
  encontro: 'Encontro',
}

export type Role = 'admin' | 'user'

export interface Me {
  id: number
  name: string
  email: string
  username: string | null
  role: Role
}

export type DoorState = 'locked' | 'available' | 'opened'

export interface CalendarDoor {
  day: number
  state: DoorState
  /** Só presente quando a janela já está desbloqueada para este utilizador. */
  surprise?: Surprise
}

export interface CalendarResponse {
  /** Calendário encerrado (a partir de 29 de dezembro): os colaboradores veem a mensagem de encerramento. */
  closed?: boolean
  closingMessage?: string[]
  today: string // AAAA-MM-DD no fuso do servidor
  adventDay: number | null
  demo: boolean
  doors: CalendarDoor[]
}

export interface AdminUserRow {
  id: number
  name: string
  email: string
  username: string | null
  role: Role
  active: boolean
  /** Conta criada pelo próprio colaborador (registo), e não pelo administrador. */
  selfRegistered: boolean
  createdAt: string
  lastAccessDate: string | null
  lastAccessTime: string | null
  totalAccesses: number
  daysAccessed: number
  daysInRange: number
  openedDoors: number
  engagement: 'regular' | 'ocasional' | 'parou' | 'nunca'
}

export interface DailyPoint {
  date: string
  adventDay: number | null
  uniqueUsers: number
  sessions: number
}

export interface Overview {
  today: string
  stats: {
    totalUsers: number
    activeUsers: number
    everAccessed: number
    accessesToday: number
    uniqueToday: number
    pendingResets: number
  }
  daily: DailyPoint[]
  attendance: {
    date: string
    entered: { id: number; name: string; email: string; firstTime: string; sessions: number }[]
    missing: { id: number; name: string; email: string; lastAccessDate: string | null }[]
  }
}

export interface AccessEntry {
  date: string
  time: string
  adventDay: number | null
}

/** Classificação: 1 ponto por cada dia do advento em que entrou + 1 ponto por cada card aberta. */
export interface RankingDay {
  day: number
  entered: boolean // entrou no calendário nesse dia
  card: boolean // abriu a card desse dia (no próprio dia ou mais tarde)
}

export interface RankingRow {
  rank: number
  id: number
  name: string
  email: string
  active: boolean
  entries: number // dias com entrada (1 ponto cada)
  cards: number // cards abertas (1 ponto cada)
  points: number
  allDays: boolean // entrou em todos os dias já decorridos
  days: RankingDay[]
}

export interface RankingResponse {
  elapsedDays: number // dias do calendário já decorridos (0–24)
  maxPoints: number // pontos possíveis até hoje
  rows: RankingRow[]
}
