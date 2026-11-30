import { motion } from 'framer-motion'
import { ChartIcon, LogoutIcon, ResetIcon } from './Icons'
import { ADVENT_DAYS } from '../../shared/calendarDays'

const ease = [0.22, 1, 0.36, 1] as const

/** Marca (canto superior esquerdo), reutilizada no login e no painel. */
export function Brand({ suffix }: { suffix?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-pine-deep">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="#DDF2EC" strokeWidth="1.8" strokeLinecap="round">
          <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
          <circle cx="12" cy="12" r="2.2" fill="#E5C87D" stroke="none" />
        </svg>
      </span>
      <span className="text-sm font-semibold tracking-tight text-pine-deep">
        Advento <span className="text-pine">’26</span>
        {suffix && <span className="ml-2 font-medium text-pine-deep/50">· {suffix}</span>}
      </span>
    </div>
  )
}

const barBtn =
  'flex h-9 items-center gap-2 rounded-full px-3 text-sm font-semibold text-pine-deep transition hover:bg-pine-mist'

/** Barra superior: marca, utilizador, reinício, demo (admin), administração e sair. */
export function TopBar({
  userName,
  isAdmin,
  demo,
  onToggleDemo,
  onReset,
  onAdmin,
  onLogout,
}: {
  userName: string
  isAdmin: boolean
  demo: boolean
  onToggleDemo: () => void
  onReset: () => void
  onAdmin: () => void
  onLogout: () => void
}) {
  return (
    <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between gap-2 px-5 pt-5 sm:px-8 sm:pt-7">
      <Brand />

      <div className="flex items-center gap-0.5 sm:gap-1">
        <span className="mr-2 hidden max-w-[12rem] truncate text-sm text-pine-deep/60 lg:inline" data-testid="user-name">
          Olá, <strong className="font-semibold text-pine-deep">{userName.split(' ')[0]}</strong>
        </span>
        {isAdmin && (
          <button
            type="button"
            role="switch"
            aria-checked={demo}
            onClick={onToggleDemo}
            data-testid="demo-toggle"
            title="Modo demonstração (apenas administradores)"
            className="flex h-9 items-center gap-2 rounded-full pl-2 pr-3 text-xs font-semibold text-pine-deep transition hover:bg-pine-mist sm:text-sm"
          >
            <span className={`relative h-5 w-9 rounded-full transition-colors ${demo ? 'bg-pine' : 'bg-pine-deep/15'}`}>
              <motion.span
                layout
                transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                className={`absolute top-0.5 h-4 w-4 rounded-full bg-cream shadow ${demo ? 'left-[18px]' : 'left-0.5'}`}
              />
            </span>
            <span className="hidden sm:inline">Demo</span>
          </button>
        )}
        <button type="button" onClick={onReset} aria-label="Reiniciar experiência" data-testid="reset" className={barBtn}>
          <ResetIcon className="h-4 w-4" />
          <span className="hidden md:inline">Reiniciar</span>
        </button>
        {isAdmin && (
          <button type="button" onClick={onAdmin} aria-label="Administração" data-testid="admin-link" className={barBtn}>
            <ChartIcon className="h-4 w-4" />
            <span className="hidden md:inline">Administração</span>
          </button>
        )}
        <button type="button" onClick={onLogout} aria-label="Terminar sessão" data-testid="logout" className={barBtn}>
          <LogoutIcon className="h-4 w-4" />
          <span className="hidden md:inline">Sair</span>
        </button>
      </div>
    </header>
  )
}

/** Pequena estrela dourada de quatro pontas. */
export function Sparkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M12 1.5c.6 5.6 4.9 9.9 10.5 10.5-5.6.6-9.9 4.9-10.5 10.5C11.4 16.9 7.1 12.6 1.5 12 7.1 11.4 11.4 7.1 12 1.5Z" fill="currentColor" />
    </svg>
  )
}

/**
 * Mensagem principal do calendário.
 * Composição em dois tempos: a frase de votos, em peso black, com «mesas
 * cheias» sublinhado a dourado e «2027» em turquesa; e o agradecimento,
 * mais pequeno, como assinatura.
 */
export function Headline({ size = 'hero', className = '' }: { size?: 'hero' | 'panel'; className?: string }) {
  const big =
    size === 'hero'
      ? 'text-[1.9rem] sm:text-[3.1rem] lg:text-[4.1rem]'
      : 'text-[1.75rem] sm:text-[2.4rem] lg:text-[2.6rem] xl:text-[3rem]'
  const small = size === 'hero' ? 'text-[1.2rem] sm:text-[1.7rem] lg:text-[2.1rem]' : 'text-[1.05rem] sm:text-[1.35rem] xl:text-[1.5rem]'
  const tone = size === 'hero' ? 'text-pine-deep' : 'text-cream'
  return (
    <div className={className}>
      <motion.h1
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, delay: 0.2, ease }}
        className={`max-w-5xl font-display leading-[1.05] ${tone} ${big}`}
      >
        Um Natal tranquilo,{' '}
        <span className="relative inline-block whitespace-nowrap">
          mesas cheias
          <svg viewBox="0 0 300 14" preserveAspectRatio="none" className="absolute -bottom-[0.13em] left-0 h-[0.2em] w-full" aria-hidden>
            <motion.path
              d="M2 9 C 60 2, 120 13, 180 6 S 270 4, 298 8"
              fill="none"
              stroke="#E5C87D"
              strokeWidth="3"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.4, delay: 1, ease: 'easeInOut' }}
            />
          </svg>
        </span>{' '}
        e um <span className={size === 'hero' ? 'text-pine' : 'text-[#5fd0bb]'}>2027</span> com tudo o que ainda está por fazer.
      </motion.h1>
      <motion.p
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 0.6, ease }}
        className={`mt-5 flex items-center gap-3 font-display leading-tight sm:mt-7 ${small} ${size === 'hero' ? 'text-pine' : 'text-[#5fd0bb]'}`}
      >
        <Sparkle className="h-[0.8em] w-[0.8em] shrink-0 text-gold" />
        Obrigado por este ano connosco.
      </motion.p>
    </div>
  )
}

/** Cabeçalho do calendário: etiqueta, subtítulo e mensagem principal. */
export function Hero() {
  return (
    <section className="relative z-10 mx-auto max-w-6xl px-5 pb-10 pt-12 sm:px-8 sm:pb-14 sm:pt-20">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
      >
        <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-pine-deep sm:text-sm sm:tracking-[0.32em]">
          Calendário de Advento Data CoLAB <span className="text-pine">2026</span>
        </p>
        <p className="text-sm text-pine-deep/60 sm:text-base">26 dias, 26 surpresas, um novo ano pela frente.</p>
      </motion.div>

      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 1.2, delay: 0.1, ease }}
        className="mt-5 h-px origin-left bg-pine-deep/15"
      />

      <Headline className="mt-10 sm:mt-14" />
    </section>
  )
}

/** Cartões de estado: progresso + contagem decrescente. */
export function StatusRow({
  openedCount,
  daysToXmas,
  availableCount,
  demo,
}: {
  openedCount: number
  daysToXmas: number
  availableCount: number
  demo: boolean
}) {
  const pct = (openedCount / ADVENT_DAYS) * 100
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, delay: 0.35, ease }}
      className="relative z-10 mx-auto grid max-w-6xl gap-3 px-5 sm:grid-cols-[1.4fr_1fr] sm:px-8"
    >
      <div className="rounded-3xl border border-pine-deep/10 bg-white/60 p-5 backdrop-blur sm:p-6">
        <div className="flex items-baseline justify-between">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-pine-deep/50">Progresso</p>
          <p className="text-sm text-pine-deep/70" data-testid="progress-label">
            <span className="font-display text-3xl text-pine-deep tabular-nums">{openedCount}</span>
            <span className="font-display text-xl text-pine-deep/40">/{ADVENT_DAYS}</span>{' '}
            surpresas descobertas
          </p>
        </div>
        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-pine-mist"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={ADVENT_DAYS}
          aria-valuenow={openedCount}
          aria-label="Surpresas descobertas"
        >
          <motion.div
            className="relative h-full rounded-full bg-gradient-to-r from-pine to-pine-deep"
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={{ type: 'spring', stiffness: 80, damping: 18 }}
          >
            {openedCount > 0 && <span className="absolute right-0 top-1/2 h-3 w-3 -translate-y-1/2 translate-x-1/2 rounded-full border-2 border-cream bg-gold" />}
          </motion.div>
        </div>
        {/* uma marca por dia */}
        <div className="mt-2 flex justify-between px-px">
          {Array.from({ length: ADVENT_DAYS }, (_, i) => (
            <span key={i} className={`h-1 w-px ${i < openedCount ? 'bg-pine' : 'bg-pine-deep/15'}`} />
          ))}
        </div>
      </div>

      <div className="relative overflow-hidden rounded-3xl bg-pine-deep p-5 text-cream sm:p-6">
        <div className="absolute inset-0 opacity-[0.07] [background-image:repeating-linear-gradient(90deg,#fff_0_1px,transparent_1px_14px)]" />
        <p className="relative text-[11px] font-bold uppercase tracking-[0.2em] text-pine-mist/60">
          {daysToXmas > 0 ? 'Contagem decrescente' : 'Hoje'}
        </p>
        <p className="relative mt-1 flex items-baseline gap-2">
          {daysToXmas > 0 ? (
            <>
              <span className="font-display text-5xl leading-none tabular-nums">{daysToXmas}</span>
              <span className="text-sm text-pine-mist/80">{daysToXmas === 1 ? 'dia para o Natal' : 'dias para o Natal'}</span>
            </>
          ) : (
            <span className="font-display text-4xl leading-none">Feliz Natal</span>
          )}
        </p>
        <p className="relative mt-3 text-xs text-pine-mist/60">
          {demo
            ? 'Modo demonstração: todas as janelas estão disponíveis.'
            : availableCount === 0
              ? 'A primeira janela abre a 1 de dezembro.'
              : `${availableCount} ${availableCount === 1 ? 'janela à tua espera' : 'janelas à tua espera'}.`}
        </p>
      </div>
    </motion.section>
  )
}
