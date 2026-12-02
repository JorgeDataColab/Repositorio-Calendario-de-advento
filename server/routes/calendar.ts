import { Router } from 'express'
import { all, isoNow, run } from '../db.ts'
import { requireUser } from '../lib/auth.ts'
import { isDayUnlocked, localParts, unlockDateFor } from '../lib/time.ts'
import { CLOSING_MESSAGE, SURPRISES } from '../content/surprises.ts'
import { config } from '../config.ts'
import type { CalendarDoor, CalendarResponse } from '../../shared/types.ts'
import { ADVENT_DAYS } from '../../shared/calendarDays.ts'

/**
 * Calendário do utilizador autenticado.
 * O servidor decide o que está desbloqueado: um colaborador só abre a janela
 * do próprio dia e as anteriores, e o browser nunca recebe o texto de uma
 * janela futura (exceto administradores em modo demonstração).
 */
export const calendarRouter = Router()
calendarRouter.use(requireUser)

/** Cards visíveis como abertas (as fechadas com «Reiniciar» contam para os pontos, mas aparecem fechadas). */
const openedDays = async (userId: number) =>
  new Set((await all<{ day: number }>('SELECT day FROM door_opens WHERE user_id = $1 AND closed_at IS NULL', [userId])).map((r) => r.day))

/** A partir do dia de encerramento (29 dez) o calendário fecha para os colaboradores. */
const isClosed = (date: string) => date >= config.closeDate

calendarRouter.get('/calendar', async (req, res) => {
  const user = req.user!
  const demo = user.role === 'admin' && req.query.demo === '1'
  const { date, adventDay } = localParts()

  // Encerrado: os colaboradores recebem só a mensagem de encerramento (sem conteúdo das janelas).
  // Os administradores continuam a ver o calendário (e um aviso de que está encerrado).
  if (isClosed(date) && user.role !== 'admin') {
    const body: CalendarResponse = {
      closed: true,
      closingMessage: CLOSING_MESSAGE,
      today: date,
      adventDay,
      demo: false,
      doors: SURPRISES.map((s) => ({ day: s.day, state: 'locked' as const })),
    }
    return res.json(body)
  }
  const opened = await openedDays(user.id)

  const doors: CalendarDoor[] = SURPRISES.map((s) => {
    const unlocked = demo || isDayUnlocked(s.day, date)
    if (opened.has(s.day) && unlocked) return { day: s.day, state: 'opened', surprise: s }
    if (unlocked) return { day: s.day, state: 'available', surprise: s }
    return { day: s.day, state: 'locked' }
  })

  const body: CalendarResponse = {
    closed: isClosed(date),
    closingMessage: isClosed(date) ? CLOSING_MESSAGE : undefined,
    today: date,
    adventDay,
    demo,
    doors,
  }
  res.json(body)
})

/**
 * Check-in: chamado pelo browser quando o calendário é aberto e quando muda o
 * dia com a página aberta. Grava utilizador, data, hora e dia do advento.
 * Uma linha por sessão e por dia (recarregar não duplica), para separar
 * "sessões" de "utilizadores únicos".
 */
calendarRouter.post('/checkin', async (req, res) => {
  const user = req.user!
  const { date, time, adventDay } = localParts()
  const changes = await run(
    `INSERT INTO access_log (user_id, session_id, date, time, advent_day, created_at)
     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (session_id, date) DO NOTHING`,
    [user.id, user.sessionId, date, time, adventDay, isoNow()],
  )
  res.json({ ok: true, recorded: changes === 1, date, time, adventDay })
})

calendarRouter.post('/doors/:day/open', async (req, res) => {
  const user = req.user!
  const day = Number(req.params.day)
  if (!Number.isInteger(day) || day < 1 || day > ADVENT_DAYS) return res.status(400).json({ error: 'Dia inválido.' })
  const demo = user.role === 'admin' && req.body?.demo === true
  const { date } = localParts()
  if (isClosed(date) && user.role !== 'admin') {
    return res.status(403).json({ error: 'O calendário do advento de 2026 terminou.' })
  }
  if (!demo && !isDayUnlocked(day, date)) {
    const [, m, d] = unlockDateFor(day).split('-').map(Number)
    return res.status(403).json({ error: `Ainda não. Esta janela abre a ${d} de ${m === 11 ? 'novembro' : 'dezembro'}.` })
  }
  // Primeira abertura fica registada (pontos); reabrir depois de «Reiniciar» só a mostra outra vez.
  await run(
    `INSERT INTO door_opens (user_id, day, opened_at) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, day) DO UPDATE SET closed_at = NULL`,
    [user.id, day, isoNow()],
  )
  res.json({ surprise: SURPRISES[day - 1] })
})

/**
 * "Reiniciar a experiência": volta a fechar as janelas no ecrã, sem apagar os pontos.
 * Só para administradores (para testar); os colaboradores não podem reiniciar o histórico.
 */
calendarRouter.delete('/progress', async (req, res) => {
  if (req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Só os administradores podem reiniciar o calendário.' })
  }
  await run('UPDATE door_opens SET closed_at = $1 WHERE user_id = $2 AND closed_at IS NULL', [isoNow(), req.user!.id])
  res.json({ ok: true })
})
