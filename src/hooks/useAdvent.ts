import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { CalendarDoor, CalendarResponse, Surprise } from '../../shared/types'

/**
 * Estado do calendário do utilizador autenticado, guardado no servidor:
 * as janelas abertas acompanham a pessoa em qualquer dispositivo.
 * O modo demonstração (só administradores) fica apenas neste browser.
 */

const DEMO_KEY = 'advento-2026:demo'
const readDemo = () => {
  try {
    return localStorage.getItem(DEMO_KEY) === '1'
  } catch {
    return false
  }
}

export function useAdvent(isAdmin: boolean) {
  const [doors, setDoors] = useState<CalendarDoor[] | null>(null)
  const [today, setToday] = useState<string | null>(null)
  const [closed, setClosed] = useState<{ closed: boolean; message: string[] }>({ closed: false, message: [] })
  const [demo, setDemoState] = useState(() => isAdmin && readDemo())
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (withDemo: boolean) => {
    try {
      const data = await api<CalendarResponse>(`/calendar${withDemo ? '?demo=1' : ''}`)
      setDoors(data.doors)
      setToday(data.today)
      setClosed({ closed: Boolean(data.closed), message: data.closingMessage ?? [] })
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    load(demo)
  }, [demo, load])

  // Volta a perguntar ao servidor de 5 em 5 minutos (desbloqueio à meia-noite sem recarregar)
  // …e também quando se volta ao separador (ex.: computador acordado no dia seguinte)
  useEffect(() => {
    const id = window.setInterval(() => load(demo), 5 * 60_000)
    const onVisible = () => document.visibilityState === 'visible' && load(demo)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [demo, load])

  /** Marca a janela como aberta (otimista) e confirma no servidor. */
  const open = useCallback(
    async (day: number): Promise<Surprise | null> => {
      setDoors((ds) => ds?.map((d) => (d.day === day && d.surprise ? { ...d, state: 'opened' } : d)) ?? ds)
      try {
        const { surprise } = await api<{ surprise: Surprise }>(`/doors/${day}/open`, { method: 'POST', body: { demo } })
        return surprise
      } catch (e) {
        await load(demo)
        throw e
      }
    },
    [demo, load],
  )

  const setDemo = useCallback((on: boolean) => {
    try {
      localStorage.setItem(DEMO_KEY, on ? '1' : '0')
    } catch {
      /* sem armazenamento */
    }
    setDemoState(on)
  }, [])

  const reset = useCallback(async () => {
    await api('/progress', { method: 'DELETE' })
    await load(demo)
  }, [demo, load])

  return { doors, today, demo, error, open, setDemo, reset, closed, reload: () => load(demo) }
}

/** Relógio que atualiza a cada minuto (contagem decrescente). */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}
