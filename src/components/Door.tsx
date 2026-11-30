import { motion, useAnimationControls, useReducedMotion } from 'framer-motion'
import { useState } from 'react'
import type { DoorState, Span } from '../lib/calendar'
import { CATEGORY_LABEL, type Surprise } from '../../shared/types'
import { adventDayInfo } from '../../shared/calendarDays'
import { CATEGORY_ICON, LockIcon, Ornament } from './Icons'

const SPAN_CLASS: Record<Span, string> = {
  single: '',
  wide: 'col-span-2',
  tall: 'row-span-2',
  big: 'col-span-2 row-span-2',
}

interface Props {
  day: number
  /** Conteúdo da janela: só chega do servidor quando ela já está desbloqueada. */
  surprise?: Surprise
  span: Span
  state: DoorState
  isToday: boolean
  index: number
  /** Chamado quando a animação de abertura termina (ou ao clicar numa porta já aberta). */
  onReveal: (day: number) => void
  /** Chamado ao clicar numa porta ainda trancada. */
  onLocked: (day: number) => void
}

/**
 * Uma porta do calendário.
 * - fechada (locked): painel verde-escuro com cadeado e data de abertura
 * - disponível (available): painel turquesa com brilho dourado, pronto a abrir
 * - aberta (opened): mostra o interior com o ícone e o título da surpresa
 *
 * A abertura é uma rotação 3D do painel sobre a dobradiça esquerda.
 */
export function Door({ day, surprise, span, state, isToday, index, onReveal, onLocked }: Props) {
  const category = surprise?.category ?? 'desejo'
  const info = adventDayInfo(day)
  // etiqueta para fins de semana e feriados nacionais
  const tag = info.holiday ? 'feriado' : info.weekend ? info.weekdayShort : null
  const title = surprise?.title ?? ''
  const panel = useAnimationControls()
  const shake = useAnimationControls()
  const reduce = useReducedMotion()
  const [opening, setOpening] = useState(false)
  const Icon = CATEGORY_ICON[category]
  const big = span === 'big'

  async function handleClick() {
    if (opening) return
    if (state === 'opened') return onReveal(day)
    if (state === 'locked') {
      onLocked(day)
      if (!reduce) await shake.start({ x: [0, -6, 6, -4, 4, 0], transition: { duration: 0.45 } })
      return
    }
    // disponível → animação de abertura
    setOpening(true)
    if (!reduce) {
      await panel.start({
        rotateY: -112,
        transition: { duration: 0.85, ease: [0.65, 0, 0.35, 1] },
      })
    }
    onReveal(day)
    setOpening(false)
  }

  const kind = info.holiday ? `, feriado (${info.holiday})` : info.weekend ? `, ${info.weekday}` : ''
  const label =
    state === 'locked'
      ? `Dia ${day}${kind}, fechado`
      : state === 'available'
        ? `Dia ${day}${kind}, disponível. Abrir surpresa`
        : `Dia ${day}${kind}, aberto: ${title}`

  const showPanel = state !== 'opened' || opening

  return (
    <motion.div
      className={`relative ${SPAN_CLASS[span]}`}
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.25 + index * 0.03, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.button
        type="button"
        onClick={handleClick}
        animate={shake}
        aria-label={label}
        data-day={day}
        data-state={state}
        whileHover={state === 'locked' ? undefined : { y: -3 }}
        whileTap={{ scale: 0.985 }}
        className="group absolute inset-0 rounded-[18px] text-left outline-none [perspective:1100px] focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-cream"
      >
        {/* ---------- Interior (visível depois de aberta) ---------- */}
        <div
          className={`absolute inset-0 overflow-hidden rounded-[18px] ${
            state === 'opened' || opening ? 'bg-pine-mist' : 'bg-pine-deep'
          }`}
        >
          {(state === 'opened' || opening) && (
            <div className="flex h-full flex-col justify-between p-3 sm:p-4">
              <div className="flex items-start justify-between">
                <span className="flex items-center gap-1.5">
                  <span className="font-display text-xl leading-none text-pine-deep/45 sm:text-2xl">{day}</span>
                  {tag && (
                    <span data-testid={`tag-${day}`} className="rounded-[5px] bg-gold/70 px-1.5 py-px text-[9px] font-bold uppercase tracking-[0.12em] text-pine-deep">{tag}</span>
                  )}
                </span>
                <Icon className={`${big ? 'h-8 w-8' : 'h-5 w-5'} text-pine`} />
              </div>
              <div>
                {big && (
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-pine">
                    {CATEGORY_LABEL[category]}
                  </p>
                )}
                <p
                  className={`font-display leading-[1.08] text-pine-deep ${
                    big ? 'text-2xl sm:text-3xl' : 'text-[14px] font-extrabold tracking-[-0.01em] sm:text-base'
                  } line-clamp-3`}
                >
                  {title}
                </p>
              </div>
              {/* sombra da dobradiça: a porta "dobrada" à esquerda */}
              <span className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-pine-deep/25 to-transparent" />
            </div>
          )}
          {opening && <div className="absolute inset-0 animate-[glow_0.9s_ease-out] bg-gold/30" />}
        </div>

        {/* ---------- Painel da porta ---------- */}
        {showPanel && (
          <motion.div
            animate={panel}
            initial={{ rotateY: 0 }}
            style={{ transformOrigin: 'left center', backfaceVisibility: 'hidden' }}
            className={`absolute inset-0 overflow-hidden rounded-[18px] shadow-door transition-colors duration-500 ${
              state === 'locked'
                ? 'bg-[linear-gradient(155deg,#21504a_0%,#193C38_55%,#132f2c_100%)]'
                : 'bg-[linear-gradient(155deg,#3cc0aa_0%,#32ae99_45%,#2a9886_100%)]'
            }`}
          >
            {/* textura de linhas finas */}
            <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:repeating-linear-gradient(90deg,#fff_0_1px,transparent_1px_14px)]" />

            {/* ornamento */}
            <Ornament
              variant={day}
              className={`pointer-events-none absolute -bottom-2 -right-2 ${
                big ? 'h-40 w-40' : span === 'tall' ? 'h-28 w-20' : 'h-20 w-16'
              } ${state === 'locked' ? 'text-gold/25' : 'text-cream/35'} transition-transform duration-700 group-hover:-rotate-6`}
            />

            {/* puxador */}
            <span
              className={`absolute right-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-full ${
                state === 'locked' ? 'bg-pine-mist/15' : 'bg-cream/50'
              }`}
            />

            <div className="relative flex h-full flex-col justify-between p-3 sm:p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span
                    className={`text-[10px] font-semibold uppercase tracking-[0.2em] ${
                      state === 'locked' ? 'text-pine-mist/45' : 'text-cream/80'
                    }`}
                  >
                    dez
                  </span>
                  {tag && (
                    <span
                      title={info.holiday ? `Feriado: ${info.holiday}` : 'Fim de semana'}
                      data-testid={`tag-${day}`}
                      className="rounded-[5px] bg-gold px-1.5 py-px text-[9px] font-bold uppercase tracking-[0.12em] text-pine-deep"
                    >
                      {/* no telemóvel, «feriado» abrevia para caber ao lado do ponto */}
                      {tag === 'feriado' ? (
                        <>
                          <span className="sm:hidden">fer.</span>
                          <span className="hidden sm:inline">feriado</span>
                        </>
                      ) : (
                        tag
                      )}
                    </span>
                  )}
                </span>
                {state === 'locked' ? (
                  <LockIcon className="h-3.5 w-3.5 text-pine-mist/40" />
                ) : (
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold opacity-60" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-gold" />
                  </span>
                )}
              </div>

              <div className="flex items-end justify-between gap-2">
                <span
                  className={`font-display leading-[0.8] tracking-tight ${
                    big ? 'text-[6rem] sm:text-[8rem]' : 'text-[2.6rem] sm:text-[3.2rem]'
                  } ${state === 'locked' ? 'text-pine-mist/70' : 'text-cream'}`}
                >
                  {day}
                </span>
                {state === 'available' && (
                  <span className="mb-1 hidden translate-y-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-cream opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 sm:inline">
                    Abrir
                  </span>
                )}
              </div>
            </div>

            {isToday && state !== 'opened' && (
              <span className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-gold px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.18em] text-pine-deep">
                Hoje
              </span>
            )}

            {/* brilho que passa ao fazer hover */}
            <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />
          </motion.div>
        )}
      </motion.button>
    </motion.div>
  )
}
