import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Door } from '../components/Door'
import { SurpriseModal } from '../components/SurpriseModal'
import { Hero, StatusRow, TopBar } from '../components/Hero'
import { ConfirmDialog, Snowfall, Toast } from '../components/Ambient'
import { LAYOUT, TOTAL_DAYS, YEAR, daysUntilChristmas, formatUnlock } from '../lib/calendar'
import { useAdvent, useNow } from '../hooks/useAdvent'
import { api } from '../lib/api'
import type { Me } from '../../shared/types'
import { MyPasswordDialog } from './admin/Dialogs'

/**
 * O calendário (área privada). Reutiliza todos os componentes da versão
 * anterior; o estado vem agora do servidor e cada entrada fica registada.
 */
export function CalendarPage({ me, onLogout, onAdmin }: { me: Me; onLogout: () => void; onAdmin: () => void }) {
  const isAdmin = me.role === 'admin'
  const { doors, today, demo, error, open, setDemo, reset, closed } = useAdvent(isAdmin)
  const now = useNow()
  const [activeDay, setActiveDay] = useState<number | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [pwOpen, setPwOpen] = useState(false)
  const toastTimer = useRef<number | undefined>(undefined)

  const notify = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2800)
  }, [])

  // ---------- Check-in: regista a entrada no calendário (uma vez por sessão e por dia) ----------
  // Regista a entrada ao abrir o calendário e sempre que o dia (do servidor) muda com
  // a página aberta — p. ex. um separador deixado aberto de um dia para o outro.
  // O servidor ignora repetições na mesma sessão e no mesmo dia.
  const checkedFor = useRef<string | null>(null)
  useEffect(() => {
    if (!today || checkedFor.current === today) return
    checkedFor.current = today
    api('/checkin', { method: 'POST', body: {} }).catch(() => {
      checkedFor.current = null
    })
  }, [today])

  const byDay = useMemo(() => new Map((doors ?? []).map((d) => [d.day, d])), [doors])
  const [y, m, d] = (today ?? '').split('-').map(Number)
  const todayDay = y === YEAR && m === 12 ? d : now.getFullYear() === YEAR && now.getMonth() === 11 ? now.getDate() : null
  const availableCount = (doors ?? []).filter((x) => x.state === 'available').length
  const openedSorted = useMemo(() => (doors ?? []).filter((x) => x.state === 'opened').map((x) => x.day), [doors])
  const openedCount = openedSorted.length
  // Dias que se podem ver (já desbloqueados: abertos ou disponíveis), por ordem 1, 2, 3…
  const unlockedDays = useMemo(() => (doors ?? []).filter((x) => x.surprise).map((x) => x.day).sort((a, b) => a - b), [doors])

  // ---------- Abrir / revelar ----------
  const reveal = useCallback(
    (day: number) => {
      const door = byDay.get(day)
      if (!door?.surprise) return
      setActiveDay(day)
      if (door.state !== 'opened') {
        open(day).catch((e) => {
          setActiveDay(null)
          notify((e as Error).message)
        })
      }
    },
    [byDay, open, notify],
  )

  const lockedNotice = useCallback(
    (day: number) => notify(`Ainda não. Esta janela abre a ${formatUnlock(day)}.`),
    [notify],
  )

  // ---------- Links diretos (#dia-7), assim que o calendário carrega ----------
  const byDayRef = useRef(byDay)
  byDayRef.current = byDay
  const revealRef = useRef(reveal)
  revealRef.current = reveal
  const loaded = doors !== null
  useEffect(() => {
    if (!loaded) return
    const handle = () => {
      const match = window.location.hash.match(/^#dia-(\d{1,2})$/)
      if (!match) return
      const day = Number(match[1])
      if (day < 1 || day > TOTAL_DAYS) return
      const door = byDayRef.current.get(day)
      if (door?.surprise) revealRef.current(day)
      else lockedNotice(day)
    }
    handle()
    window.addEventListener('hashchange', handle)
    return () => window.removeEventListener('hashchange', handle)
  }, [loaded, lockedNotice])

  const closeModal = useCallback(() => {
    setActiveDay(null)
    if (window.location.hash) {
      try {
        history.replaceState(null, '', window.location.pathname + window.location.search)
      } catch {
        /* ignora */
      }
    }
  }, [])

  /**
   * Setas da janela: avançam/recuam pela ordem dos dias (1 → 2 → 3…), só por
   * dias já desbloqueados — nunca para um dia fechado. Se o dia seguinte ainda
   * não tinha sido aberto, abre-o (e conta como card aberta).
   */
  const navigate = useCallback(
    (dir: -1 | 1) => {
      if (activeDay == null) return
      const i = unlockedDays.indexOf(activeDay)
      const next = unlockedDays[i + dir]
      if (next) reveal(next)
    },
    [activeDay, unlockedDays, reveal],
  )

  const toggleDemo = () => {
    setDemo(!demo)
    notify(demo ? 'Modo demonstração desligado.' : 'Modo demonstração: todas as janelas desbloqueadas.')
  }

  const doReset = async () => {
    setConfirmReset(false)
    setActiveDay(null)
    try {
      await reset()
      notify('Calendário reiniciado. Todas as portas voltaram a fechar.')
    } catch (e) {
      notify((e as Error).message)
    }
  }

  const active = activeDay ? (byDay.get(activeDay)?.surprise ?? null) : null
  const activeIdx = activeDay ? unlockedDays.indexOf(activeDay) : -1
  const nothingYet = loaded && !demo && availableCount === 0 && openedCount === 0

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-cream font-sans text-pine-deep antialiased">
      {/* Fundo: halos suaves + neve */}
      <div className="pointer-events-none fixed inset-0 -z-0">
        <div className="absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-pine-mist/70 blur-3xl" />
        <div className="absolute -right-32 top-1/3 h-[28rem] w-[28rem] rounded-full bg-gold/10 blur-3xl" />
      </div>
      <Snowfall />

      <TopBar
        userName={me.name}
        isAdmin={isAdmin}
        demo={demo}
        onToggleDemo={toggleDemo}
        onReset={closed.closed && !isAdmin ? undefined : () => setConfirmReset(true)}
        onAdmin={onAdmin}
        onLogout={onLogout}
      />
      <Hero />
      {closed.closed && !isAdmin ? (
        // ---------- Calendário encerrado (a partir de 29 de dezembro) ----------
        <main className="relative z-10 mx-auto max-w-6xl px-5 pb-20 pt-4 sm:px-8">
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.3 }}
            data-testid="closing"
            className="relative overflow-hidden rounded-[28px] bg-pine-deep px-7 py-12 text-cream sm:px-12 sm:py-16"
          >
            <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-pine/30 blur-3xl" />
            <p className="relative text-[11px] font-bold uppercase tracking-[0.28em] text-gold">Até ao próximo Natal</p>
            <h2 className="relative mt-4 max-w-3xl font-display text-[2rem] leading-[1.08] sm:text-[2.8rem]">{closed.message[0]}</h2>
            {closed.message.slice(1).map((line, i) => (
              <p
                key={i}
                className={`relative mt-5 max-w-2xl leading-relaxed ${i === closed.message.length - 2 ? 'font-display text-xl text-[#5fd0bb] sm:text-2xl' : 'text-lg text-pine-mist/85'}`}
              >
                {line}
              </p>
            ))}
          </motion.section>
        </main>
      ) : (
        <>
      <StatusRow daysToXmas={daysUntilChristmas(today ? new Date(`${today}T12:00:00`) : now)} availableCount={availableCount} started={(doors ?? []).some((x) => x.state !== 'locked')} demo={demo} />

      <main className="relative z-10 mx-auto max-w-6xl px-5 pb-16 pt-10 sm:px-8 sm:pt-12">
        {closed.closed && isAdmin && (
          <p className="mb-5 rounded-2xl border border-gold/50 bg-gold/10 px-5 py-3 text-sm text-pine-deep/80" data-testid="closed-admin-note">
            O calendário está <strong>encerrado para os colaboradores</strong> (veem a mensagem de encerramento). Como administrador, continuas a ver as janelas.
          </p>
        )}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-3xl text-pine-deep sm:text-4xl">As {TOTAL_DAYS} janelas</h2>
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-pine-deep/60">
            <li className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[4px] bg-pine-deep" /> Fechada
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[4px] bg-pine ring-2 ring-gold/60 ring-offset-1 ring-offset-cream" /> Disponível
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[4px] border border-pine/30 bg-pine-mist" /> Aberta
            </li>
            <li className="flex items-center gap-1.5">
              <span className="rounded-[4px] bg-gold px-1 text-[9px] font-bold uppercase text-pine-deep">sáb</span> Fim de semana / feriado / férias
            </li>
          </ul>
        </div>

        {nothingYet && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="mb-5 flex flex-col items-start justify-between gap-3 rounded-2xl border border-gold/40 bg-gold/10 px-5 py-4 sm:flex-row sm:items-center"
          >
            <p className="text-sm text-pine-deep/80">
              As janelas abrem, uma por dia, a partir de <strong>1 de dezembro</strong>.{' '}
              {isAdmin ? 'Queres ver como fica?' : 'Volta nesse dia para descobrir a primeira surpresa.'}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={toggleDemo}
                className="h-9 shrink-0 rounded-full bg-pine-deep px-4 text-sm font-semibold text-cream transition hover:bg-pine"
              >
                Experimentar o modo demonstração
              </button>
            )}
          </motion.div>
        )}

        {error && (
          <p role="alert" className="mb-5 rounded-2xl border border-red-300/60 bg-red-50 px-5 py-3 text-sm text-red-900">
            {error}
          </p>
        )}

        <p className="mb-4 text-sm text-pine-deep/60" data-testid="weekend-note">
          Fins de semana, feriados (1 e 8 de dezembro) e o dia de férias (24) estão assinalados a dourado. Não perdes nada: as
          janelas dos dias que já passaram ficam à tua espera, e a última, a de 24, fica disponível até segunda-feira, dia 28.
        </p>

        <div
          data-testid="grid"
          className="grid grid-flow-row-dense auto-rows-[104px] grid-cols-3 gap-2.5 sm:auto-rows-[128px] sm:grid-cols-4 sm:gap-3 lg:auto-rows-[136px] lg:grid-cols-6 lg:gap-4"
        >
          {loaded &&
            LAYOUT.map(({ day, span }, i) => (
            <Door
              key={day}
              index={i}
              day={day}
              surprise={byDay.get(day)?.surprise}
              span={span}
              state={byDay.get(day)?.state ?? 'locked'}
              isToday={todayDay === day}
              onReveal={reveal}
              onLocked={lockedNotice}
            />
          ))}
        </div>
      </main>
        </>
      )}

      <footer className="relative z-10 mx-auto flex max-w-6xl flex-col gap-2 border-t border-pine-deep/10 px-5 py-8 text-xs text-pine-deep/50 sm:flex-row sm:justify-between sm:px-8">
        <p>Calendário de Advento Data CoLAB 2026 · O teu progresso fica guardado na tua conta.</p>
        <p className="flex gap-4">
          <button type="button" onClick={() => setPwOpen(true)} className="font-semibold text-pine-deep/70 underline-offset-4 hover:underline">
            Alterar palavra-passe
          </button>
        </p>
      </footer>

      <SurpriseModal
        surprise={active}
        onClose={closeModal}
        onNavigate={navigate}
        canPrev={activeIdx > 0}
        canNext={activeIdx >= 0 && activeIdx < unlockedDays.length - 1}
      />

      <ConfirmDialog
        open={confirmReset}
        title="Reiniciar o calendário?"
        body="Todas as janelas voltam a fechar e o progresso é apagado. As surpresas continuam cá à tua espera."
        confirmLabel="Reiniciar"
        onConfirm={doReset}
        onCancel={() => setConfirmReset(false)}
      />

      <MyPasswordDialog
        open={pwOpen}
        onClose={() => setPwOpen(false)}
        onSaved={(msg) => {
          setPwOpen(false)
          notify(msg)
        }}
      />

      <Toast message={toast} />
    </div>
  )
}
