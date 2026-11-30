import { Router } from 'express'
import { db, isoNow } from '../db.ts'
import { requireUser } from '../lib/auth.ts'
import { isDayUnlocked, localParts } from '../lib/time.ts'
import { SURPRISES } from '../content/surprises.ts'
import type { CalendarDoor, CalendarResponse } from '../../shared/types.ts'

/**
 * Calendário do utilizador autenticado.
 * O servidor decide o que está desbloqueado: o browser nunca recebe o
 * texto de uma janela futura (exceto administradores em modo demo).
 */
export const calendarRouter = Router()
calendarRouter.use(requireUser)

const openedDays = (userId: number) =>
  new Set((db.prepare('SELECT day FROM door_opens WHERE user_id = ?').all(userId) as { day: number }[]).map((r) => r.day))

calendarRouter.get('/calendar', (req, res) => {
  const user = req.user!
  const demo = user.role === 'admin' && req.query.demo === '1'
  const { date, adventDay } = localParts()
  const opened = openedDays(user.id)

  const doors: CalendarDoor[] = SURPRISES.map((s) => {
    const unlocked = demo || isDayUnlocked(s.day, date)
    if (opened.has(s.day)) return { day: s.day, state: 'opened', surprise: s }
    if (unlocked) return { day: s.day, state: 'available', surprise: s }
    return { day: s.day, state: 'locked' }
  })

  const body: CalendarResponse = { today: date, adventDay, demo, doors }
  res.json(body)
})

/**
 * Check-in: chamado pelo browser sempre que o calendário é aberto.
 * Grava utilizador, data, hora e dia do advento. Uma linha por sessão e
 * por dia (recarregar a página não duplica), para separar "sessões" de
 * "utilizadores únicos".
 */
calendarRouter.post('/checkin', (req, res) => {
  const user = req.user!
  const { date, time, adventDay } = localParts()
  const info = db
    .prepare(
      `INSERT OR IGNORE INTO access_log (user_id, session_id, date, time, advent_day, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(user.id, user.sessionId, date, time, adventDay, isoNow())
  res.json({ ok: true, recorded: info.changes === 1, date, time, adventDay })
})

calendarRouter.post('/doors/:day/open', (req, res) => {
  const user = req.user!
  const day = Number(req.params.day)
  if (!Number.isInteger(day) || day < 1 || day > 24) return res.status(400).json({ error: 'Dia inválido.' })
  const demo = user.role === 'admin' && req.body?.demo === true
  const { date } = localParts()
  if (!demo && !isDayUnlocked(day, date)) {
    return res.status(403).json({ error: `Ainda não. Esta janela abre a ${day} de dezembro.` })
  }
  db.prepare('INSERT OR IGNORE INTO door_opens (user_id, day, opened_at) VALUES (?, ?, ?)').run(user.id, day, isoNow())
  res.json({ surprise: SURPRISES[day - 1] })
})

/** "Reiniciar a experiência": fecha de novo as janelas deste utilizador. */
calendarRouter.delete('/progress', (req, res) => {
  db.prepare('DELETE FROM door_opens WHERE user_id = ?').run(req.user!.id)
  res.json({ ok: true })
})
