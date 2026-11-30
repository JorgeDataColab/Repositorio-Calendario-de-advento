/**
 * MODO PRÉ-VISUALIZAÇÃO (build com VITE_PREVIEW=1)
 * ------------------------------------------------
 * Imita a API do servidor dentro do browser, com dados de exemplo em memória,
 * para se poder ver a interface sem o servidor Node (por exemplo, num link de
 * pré-visualização). NÃO tem segurança real e nunca entra no build de produção:
 * só é importado quando VITE_PREVIEW está definido.
 */
import { ApiError } from '../lib/api'
import { SURPRISES } from '../../server/content/surprises'
import type { AdminUserRow, CalendarDoor, RankingRow, Role } from '../../shared/types'
import { ADVENT_DAYS, adventDayInfo } from '../../shared/calendarDays'

export const PREVIEW_TODAY = '2026-12-09'
export const PREVIEW_ACCOUNTS = { password: 'Natal2026' }

type U = { id: number; name: string; email: string; username: string | null; role: Role; active: boolean; password: string; createdAt: string; self?: boolean }
type A = { uid: number; sid: string; date: string; time: string; day: number | null }

// ---------- dados de exemplo ----------
let seq = 1
const users: U[] = []
const access: A[] = []
const opens = new Set<string>()
const resets: { id: number; uid: number; createdAt: string; resolved: boolean }[] = []
let current: { uid: number; sid: string } | null = null

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function add(name: string, username: string | null, role: Role = 'user') {
  const first = name.split(' ')[0].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  users.push({ id: seq++, name, email: `${first}@datacolab.pt`, username, role, active: true, password: PREVIEW_ACCOUNTS.password, createdAt: '2026-11-28T10:00:00.000Z' })
}
add('Ana Ferreira', 'ana', 'admin')
const people = ['Rui Costa', 'Marta Lopes', 'João Reis', 'Inês Santos', 'Pedro Alves', 'Sofia Martins', 'Tiago Sousa', 'Beatriz Gomes', 'Miguel Pinto', 'Catarina Rocha', 'André Carvalho', 'Rita Fonseca', 'Hugo Mendes', 'Leonor Dias']
people.forEach((n, i) => add(n, i === 0 ? 'rui' : null))
const r = rng(7)
const probs = [1, 0.9, 0.85, 0.85, 0.75, 0.7, 0.6, 0.55, 0.5, 0.35, 0.3, 0, 0, 0.9]
users.slice(1).forEach((u, i) => {
  for (let d = 1; d <= 8; d++) {
    if (i === 9 && d > 4) continue // alguém que deixou de aceder
    if (r() < probs[i]) {
      if (i === 0 || r() < 0.8) opens.add(`${u.id}:${d}`)
      const n = 1 + Number(r() < 0.25)
      for (let k = 0; k < n; k++) {
        const h = String(8 + Math.floor(r() * 10)).padStart(2, '0')
        const m = String(Math.floor(r() * 60)).padStart(2, '0')
        access.push({ uid: u.id, sid: `seed-${u.id}-${d}-${k}`, date: `2026-12-0${d}`, time: `${h}:${m}:00`, day: d })
      }
    }
  }
})
// hoje (dia 9) já entraram algumas pessoas
;[3, 5, 8, 14].forEach((id, k) => access.push({ uid: id, sid: `seed-${id}-9`, date: PREVIEW_TODAY, time: `0${8 + k}:1${k}:00`, day: 9 }))
resets.push({ id: 1, uid: 3, createdAt: '2026-12-09T08:42:00.000Z', resolved: false })

// ---------- utilitários ----------
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const dateRange = (from: string, to: string) => {
  const out: string[] = []
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d)
  return out
}
const adventDay = (date: string) => (date >= '2026-12-01' && date <= '2026-12-28' ? Math.min(24, Number(date.slice(8))) : null)
const nowTime = () => new Date().toTimeString().slice(0, 8)
const fail = (status: number, msg: string, field?: string): never => {
  throw new ApiError(status, msg, field)
}
const me = () => {
  const u = current && users.find((x) => x.id === current!.uid && x.active)
  if (!u) fail(401, 'Sessão inválida ou expirada. Inicia sessão novamente.')
  return u!
}
const pub = (u: U) => ({ id: u.id, name: u.name, email: u.email, username: u.username, role: u.role })
const participants = () => users.filter((u) => u.role === 'user')
const isUser = (uid: number) => users.find((u) => u.id === uid)?.role === 'user'

function validateUser(b: Record<string, unknown>, creating: boolean, selfId?: number) {
  const name = String(b.name ?? '').trim()
  const email = String(b.email ?? '').trim().toLowerCase()
  const username = String(b.username ?? '').trim().toLowerCase() || null
  if (name.length < 2) fail(400, 'Indica o nome (mínimo 2 caracteres).', 'name')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Indica um email válido.', 'email')
  if (!email.endsWith('@datacolab.pt')) fail(400, 'Usa um email @datacolab.pt.', 'email')
  if (username && !/^[a-z0-9._-]{3,32}$/.test(username)) fail(400, 'O nome de utilizador deve ter 3 a 32 caracteres.', 'username')
  if (users.some((u) => u.id !== selfId && u.email === email)) fail(409, 'Já existe uma conta com este email.')
  if (username && users.some((u) => u.id !== selfId && u.username === username)) fail(409, 'Este nome de utilizador já está a ser usado.')
  if (creating) checkPassword(String(b.password ?? ''))
  return { name, email, username }
}
function checkPassword(p: string) {
  if (p.length < 10) fail(400, 'A palavra-passe deve ter pelo menos 10 caracteres.', 'password')
  if (!/[A-Za-zÀ-ÿ]/.test(p) || !/\d/.test(p)) fail(400, 'A palavra-passe deve combinar letras e números.', 'password')
}

function engagement(u: U, today: string): AdminUserRow['engagement'] {
  const mine = access.filter((a) => a.uid === u.id)
  if (!mine.length) return 'nunca'
  const last = mine.map((a) => a.date).sort().at(-1)!
  const since = addDays(today, -6)
  const days = new Set(mine.filter((a) => a.date >= since && a.date <= today).map((a) => a.date)).size
  if (days >= Math.ceil(7 * 0.6)) return 'regular'
  if (last <= addDays(today, -3)) return 'parou'
  return 'ocasional'
}

// ---------- "rotas" ----------
export async function mockApi(path: string, method: string, body: unknown): Promise<unknown> {
  await new Promise((res) => setTimeout(res, 120)) // simula a rede
  const url = new URL(path, 'http://preview')
  const p = url.pathname
  const q = url.searchParams
  const b = (body ?? {}) as Record<string, unknown>
  const today = PREVIEW_TODAY
  let m: RegExpMatchArray | null

  if (p === '/setup/status') return { needsSetup: false, signupEnabled: true, allowedEmailDomains: ['datacolab.pt'] }
  if (p === '/auth/register' && method === 'POST') {
    const name = String(b.name ?? '').trim()
    const email = String(b.email ?? '').trim().toLowerCase()
    if (name.length < 2) fail(400, 'Indica o nome (mínimo 2 caracteres).', 'name')
    if (!email.endsWith('@datacolab.pt')) fail(400, 'Usa um email @datacolab.pt.', 'email')
    if (users.some((u) => u.email === email)) fail(409, 'Já existe uma conta com este email. Inicia sessão ou usa «Esqueceste-te da palavra-passe?».', 'email')
    checkPassword(String(b.password ?? ''))
    const u: U = { id: seq++, name, email, username: null, role: 'user', active: true, password: String(b.password), createdAt: new Date().toISOString(), self: true }
    users.push(u)
    current = { uid: u.id, sid: Math.random().toString(36) }
    return { user: pub(u) }
  }
  if (p === '/auth/login' && method === 'POST') {
    const id = String(b.identifier ?? '').trim().toLowerCase()
    const u = users.find((x) => x.email === id || x.username === id)
    if (!u || u.password !== b.password) fail(401, 'Email, nome de utilizador ou palavra-passe incorretos.')
    if (!u!.active) fail(403, 'Esta conta está desativada. Fala com o administrador.')
    current = { uid: u!.id, sid: Math.random().toString(36) }
    return { user: pub(u!) }
  }
  if (p === '/auth/me') {
    if (!current) fail(401, 'Sessão inválida.')
    return { user: pub(me()) }
  }
  if (p === '/auth/logout') {
    current = null
    return { ok: true }
  }
  if (p === '/auth/forgot') {
    const id = String(b.identifier ?? '').trim().toLowerCase()
    if (!id) fail(400, 'Indica o email ou o nome de utilizador.', 'identifier')
    const u = users.find((x) => x.email === id || x.username === id)
    if (u && !resets.some((x) => x.uid === u.id && !x.resolved)) resets.push({ id: resets.length + 1, uid: u.id, createdAt: new Date().toISOString(), resolved: false })
    return { ok: true, message: 'Se existir uma conta com estes dados, o pedido foi enviado ao administrador, que te fará chegar uma nova palavra-passe.' }
  }
  if (p === '/auth/password') {
    const u = me()
    if (b.current !== u.password) fail(400, 'A palavra-passe atual não está correta.', 'current')
    checkPassword(String(b.password ?? ''))
    u.password = String(b.password)
    return { ok: true }
  }

  // ----- calendário -----
  if (p === '/calendar') {
    const u = me()
    const demo = u.role === 'admin' && q.get('demo') === '1'
    const doors: CalendarDoor[] = SURPRISES.map((s) => {
      if (opens.has(`${u.id}:${s.day}`)) return { day: s.day, state: 'opened', surprise: s }
      if (demo || s.day <= 9) return { day: s.day, state: 'available', surprise: s }
      return { day: s.day, state: 'locked' }
    })
    return { today, adventDay: 9, demo, doors }
  }
  if (p === '/checkin') {
    const u = me()
    const dup = access.some((a) => a.sid === current!.sid && a.date === today)
    if (!dup) access.push({ uid: u.id, sid: current!.sid, date: today, time: nowTime(), day: 9 })
    return { ok: true, recorded: !dup }
  }
  if ((m = p.match(/^\/doors\/(\d+)\/open$/))) {
    const u = me()
    const day = Number(m[1])
    if (day > 9 && !(u.role === 'admin' && b.demo === true)) fail(403, `Ainda não. Esta janela abre a ${day} de dezembro.`)
    opens.add(`${u.id}:${day}`)
    return { surprise: SURPRISES[day - 1] }
  }
  if (p === '/progress' && method === 'DELETE') {
    const u = me()
    for (let d = 1; d <= ADVENT_DAYS; d++) opens.delete(`${u.id}:${d}`)
    return { ok: true }
  }

  // ----- administração -----
  if (p.startsWith('/admin')) {
    if (me().role !== 'admin') fail(403, 'Acesso reservado a administradores.')
    const from = q.get('from') || '2026-12-01'
    const to = q.get('to') || '2026-12-24'
    const pa = access.filter((a) => isUser(a.uid))

    if (p === '/admin/overview') {
      const day = q.get('date') || today
      const todays = pa.filter((a) => a.date === today)
      const entered = participants()
        .map((u) => {
          const list = pa.filter((a) => a.uid === u.id && a.date === day)
          return list.length ? { id: u.id, name: u.name, email: u.email, firstTime: list.map((a) => a.time).sort()[0], sessions: list.length } : null
        })
        .filter(Boolean)
        .sort((x, y) => x!.firstTime.localeCompare(y!.firstTime))
      const missing = participants()
        .filter((u) => u.active && !pa.some((a) => a.uid === u.id && a.date === day))
        .map((u) => ({ id: u.id, name: u.name, email: u.email, lastAccessDate: pa.filter((a) => a.uid === u.id).map((a) => a.date).sort().at(-1) ?? null }))
        .sort((x, y) => x.name.localeCompare(y.name, 'pt'))
      return {
        today,
        range: { from, to },
        stats: {
          totalUsers: participants().length,
          activeUsers: participants().filter((u) => u.active).length,
          everAccessed: new Set(pa.map((a) => a.uid)).size,
          accessesToday: todays.length,
          uniqueToday: new Set(todays.map((a) => a.uid)).size,
          pendingResets: resets.filter((x) => !x.resolved).length,
        },
        daily: dateRange(from, to).map((d) => {
          const list = pa.filter((a) => a.date === d)
          return { date: d, adventDay: adventDay(d), uniqueUsers: new Set(list.map((a) => a.uid)).size, sessions: list.length }
        }),
        attendance: { date: day, entered, missing },
      }
    }

    if (p === '/admin/users' && method === 'GET') {
      const term = (q.get('q') || '').trim().toLowerCase()
      const daysInRange = dateRange(from, to < today ? to : today).length
      const list = users
        .filter((u) => !term || `${u.name} ${u.email} ${u.username ?? ''}`.toLowerCase().includes(term))
        .sort((x, y) => Number(x.role === 'admin') - Number(y.role === 'admin') || x.name.localeCompare(y.name, 'pt'))
        .map((u): AdminUserRow => {
          const mine = access.filter((a) => a.uid === u.id)
          const last = mine.map((a) => `${a.date} ${a.time}`).sort().at(-1) ?? null
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            username: u.username,
            role: u.role,
            active: u.active,
            selfRegistered: Boolean(u.self),
            createdAt: u.createdAt,
            lastAccessDate: last?.slice(0, 10) ?? null,
            lastAccessTime: last?.slice(11) ?? null,
            totalAccesses: mine.length,
            daysAccessed: new Set(mine.filter((a) => a.date >= from && a.date <= to).map((a) => a.date)).size,
            daysInRange,
            openedDoors: [...opens].filter((k) => k.startsWith(`${u.id}:`)).length,
            engagement: engagement(u, today),
          }
        })
      return { users: list, range: { from, to } }
    }
    if ((m = p.match(/^\/admin\/users\/(\d+)\/history$/))) {
      const id = Number(m[1])
      const entries = access
        .filter((a) => a.uid === id)
        .sort((x, y) => `${y.date}${y.time}`.localeCompare(`${x.date}${x.time}`))
        .map((a) => ({ date: a.date, time: a.time, adventDay: a.day }))
      const openedDoors = Array.from({ length: ADVENT_DAYS }, (_, i) => i + 1).filter((d) => opens.has(`${id}:${d}`))
      return { entries, openedDoors }
    }
    if (p === '/admin/users' && method === 'POST') {
      const v = validateUser(b, true)
      users.push({ id: seq++, ...v, role: b.role === 'admin' ? 'admin' : 'user', active: true, password: String(b.password), createdAt: new Date().toISOString() })
      return { id: seq - 1 }
    }
    if ((m = p.match(/^\/admin\/users\/(\d+)\/password$/))) {
      checkPassword(String(b.password ?? ''))
      const u = users.find((x) => x.id === Number(m![1]))
      if (!u) fail(404, 'Utilizador não encontrado.')
      u!.password = String(b.password)
      resets.forEach((x) => x.uid === u!.id && (x.resolved = true))
      return { ok: true }
    }
    if ((m = p.match(/^\/admin\/users\/(\d+)$/))) {
      const id = Number(m[1])
      const u = users.find((x) => x.id === id)
      if (!u) fail(404, 'Utilizador não encontrado.')
      const self = id === current!.uid
      if (method === 'DELETE') {
        if (self) fail(400, 'Não podes eliminar a tua própria conta.')
        users.splice(users.indexOf(u!), 1)
        return { ok: true }
      }
      if (self && (b.active === false || b.role === 'user')) fail(400, 'Não podes desativar nem retirar permissões à tua própria conta.')
      if ('name' in b) Object.assign(u!, validateUser({ ...u, ...b }, false, id))
      if (typeof b.active === 'boolean') u!.active = b.active
      if (b.role === 'admin' || b.role === 'user') u!.role = b.role
      return { ok: true }
    }
    if (p === '/admin/reset-requests') {
      return {
        requests: resets
          .filter((x) => !x.resolved)
          .map((x) => {
            const u = users.find((y) => y.id === x.uid)!
            return { id: x.id, createdAt: x.createdAt, userId: u.id, name: u.name, email: u.email }
          }),
      }
    }
    if ((m = p.match(/^\/admin\/reset-requests\/(\d+)\/dismiss$/))) {
      resets.forEach((x) => x.id === Number(m![1]) && (x.resolved = true))
      return { ok: true }
    }
    if (p === '/admin/ranking') {
      const elapsed = 9
      const rows: RankingRow[] = participants().map((u) => {
        const days = Array.from({ length: ADVENT_DAYS }, (_, i) => ({
          day: i + 1,
          entered: access.some((a) => a.uid === u.id && a.day === i + 1),
          card: opens.has(`${u.id}:${i + 1}`),
        }))
        const entries = days.filter((d) => d.entered).length
        const cards = days.filter((d) => d.card).length
        return { rank: 0, id: u.id, name: u.name, email: u.email, active: u.active, entries, cards, points: entries + cards, allDays: days.slice(0, elapsed).filter((d) => !adventDayInfo(d.day).nonWorking).every((d) => d.entered), days }
      })
      rows.sort((x, y) => y.points - x.points || y.entries - x.entries || x.name.localeCompare(y.name, 'pt'))
      rows.forEach((row, i) => (row.rank = i > 0 && rows[i - 1].points === row.points ? rows[i - 1].rank : i + 1))
      return { elapsedDays: elapsed, maxPoints: elapsed * 2, rows }
    }
  }
  return fail(404, 'Não disponível na pré-visualização.')
}
