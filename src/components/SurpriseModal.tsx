import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { CATEGORY_LABEL, type Surprise } from '../../shared/types'
import { ADVENT_DAYS, adventDayInfo } from '../../shared/calendarDays'
import { ArrowIcon, CATEGORY_ICON, CloseIcon, Ornament } from './Icons'

interface Props {
  surprise: Surprise | null
  onClose: () => void
  onNavigate: (dir: -1 | 1) => void
  canPrev: boolean
  canNext: boolean
}

/** Pequena explosão de partículas douradas no momento da revelação. */
function Burst() {
  const pieces = Array.from({ length: 14 })
  return (
    <div className="pointer-events-none absolute left-1/2 top-24 sm:top-28" aria-hidden>
      {pieces.map((_, i) => {
        const angle = (i / pieces.length) * Math.PI * 2
        const dist = 70 + (i % 3) * 26
        return (
          <motion.span
            key={i}
            className={`absolute block rounded-full ${i % 2 ? 'h-1.5 w-1.5 bg-gold' : 'h-1 w-1 bg-cream'}`}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
            animate={{ x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, opacity: [0, 1, 0], scale: [0.4, 1, 0.6] }}
            transition={{ duration: 1.1, delay: 0.25, ease: 'easeOut' }}
          />
        )
      })}
    </div>
  )
}

/**
 * Janela modal com a surpresa do dia.
 * Fecha com o botão, com Esc ou clicando fora. As setas ← → (botões ou
 * teclado) andam pela ordem dos dias — 1, 2, 3… — só pelos dias já
 * desbloqueados; o contador mostra o dia atual (ex.: 3/26).
 */
export function SurpriseModal({ surprise, onClose, onNavigate, canPrev, canNext }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!surprise) return
    closeRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft' && canPrev) onNavigate(-1)
      if (e.key === 'ArrowRight' && canNext) onNavigate(1)
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [surprise, onClose, onNavigate, canPrev, canNext])

  const isFinale = surprise?.day === 24

  return (
    <AnimatePresence>
      {surprise && (
        <motion.div
          className="fixed inset-0 z-50 overflow-y-auto overscroll-contain"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
        >
          <div className="fixed inset-0 bg-pine-deep/70 backdrop-blur-md" onClick={onClose} />

          {/* No telemóvel, uma janela com muito texto pode ser mais alta do que o ecrã: arrasta-se para ler tudo */}
          <div className="pointer-events-none relative flex min-h-full items-end justify-center p-3 sm:items-center sm:p-6">
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="surprise-title"
            data-testid="surprise-modal"
            className="pointer-events-auto relative my-auto w-full max-w-lg overflow-hidden rounded-[28px] bg-cream shadow-soft"
            initial={{ y: 60, scale: 0.94, opacity: 0, rotateX: 8 }}
            animate={{ y: 0, scale: 1, opacity: 1, rotateX: 0 }}
            exit={{ y: 30, scale: 0.97, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 24 }}
            style={{ transformPerspective: 1200 }}
          >
            {/* ---------- Cabeçalho ---------- */}
            <div
              className={`relative h-44 overflow-hidden sm:h-52 ${
                isFinale
                  ? 'bg-[radial-gradient(120%_120%_at_20%_0%,#3cc0aa_0%,#193C38_60%)]'
                  : 'bg-[linear-gradient(150deg,#3cc0aa_0%,#32ae99_40%,#193C38_100%)]'
              }`}
            >
              <motion.div
                initial={{ rotate: -20, opacity: 0, scale: 0.8 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                transition={{ delay: 0.15, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                className="absolute -right-6 -top-4"
              >
                <Ornament variant={surprise.day} className="h-56 w-40 text-cream/25" />
              </motion.div>
              <Burst />

              <div className="relative flex h-full items-end justify-between p-6 sm:p-7">
                <div className="min-w-0">
                  <motion.p
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-pine-mist/80 sm:tracking-[0.22em]"
                  >
                    {(() => {
                      const info = adventDayInfo(surprise.day)
                      return (
                        <>
                          {info.weekday}, {surprise.day} de dezembro
                          {info.label && (
                            <span className="mt-1.5 block w-fit whitespace-nowrap rounded bg-gold px-1.5 py-px text-pine-deep" title={info.label}>
                              {/* no telemóvel só «Feriado», para caber */}
                              <span className="sm:hidden">{info.holiday ? 'Feriado' : info.label}</span>
                              <span className="hidden sm:inline">{info.label}</span>
                            </span>
                          )}
                        </>
                      )
                    })()}
                  </motion.p>
                  <motion.span
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1, type: 'spring', stiffness: 160, damping: 18 }}
                    className="block font-display text-[4.5rem] leading-[0.8] text-cream sm:text-[7rem]"
                  >
                    {surprise.day}
                  </motion.span>
                </div>
                <motion.span
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.3 }}
                  className="mb-1 inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-cream/25 bg-cream/10 px-3 py-1.5 text-[11px] font-semibold text-cream backdrop-blur"
                >
                  {(() => {
                    const Icon = CATEGORY_ICON[surprise.category]
                    return <Icon className="h-3.5 w-3.5 text-gold" strokeWidth={1.8} />
                  })()}
                  {CATEGORY_LABEL[surprise.category]}
                </motion.span>
              </div>

              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-cream/15 text-cream backdrop-blur transition hover:bg-cream/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
              >
                <CloseIcon className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            {/* ---------- Conteúdo ---------- */}
            <div className="p-6 pt-6 sm:p-8 sm:pt-7">
              <AnimatePresence mode="wait">
                <motion.div
                  key={surprise.day}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ delay: 0.25, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                >
                  <h2
                    id="surprise-title"
                    className={`whitespace-pre-line font-display leading-[1.08] text-pine-deep ${
                      isFinale ? 'text-[1.7rem] sm:text-[2.3rem]' : 'text-[1.25rem] font-bold tracking-[-0.015em] sm:text-[1.65rem]'
                    }`}
                  >
                    {isFinale ? `«${surprise.message}»` : surprise.message}
                  </h2>

                  {surprise.extra && (
                    <div className="mt-5 border-l-2 border-gold pl-4">
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold-ink">{surprise.extra.label}</p>
                      <p className="mt-1 text-[15px] leading-relaxed text-pine-deep/80">{surprise.extra.text}</p>
                    </div>
                  )}

                  {surprise.ps && <p className="mt-4 text-sm italic text-pine-deep/60" data-testid="surprise-ps">{surprise.ps}</p>}
                </motion.div>
              </AnimatePresence>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-pine-deep/10 pt-5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onNavigate(-1)}
                    disabled={!canPrev}
                    aria-label="Dia anterior"
                    className="grid h-10 w-10 place-items-center rounded-full text-pine-deep transition hover:bg-pine-mist disabled:opacity-25 disabled:hover:bg-transparent"
                  >
                    <ArrowIcon dir="left" className="h-4 w-4" />
                  </button>
                  <span className="px-1 text-xs font-medium tabular-nums text-pine-deep/50" data-testid="modal-position">
                    {surprise.day}/{ADVENT_DAYS}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate(1)}
                    disabled={!canNext}
                    aria-label="Dia seguinte"
                    className="grid h-10 w-10 place-items-center rounded-full text-pine-deep transition hover:bg-pine-mist disabled:opacity-25 disabled:hover:bg-transparent"
                  >
                    <ArrowIcon className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-pine-deep px-5 text-sm font-semibold text-cream transition hover:bg-pine"
                  >
                    Voltar ao calendário
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
