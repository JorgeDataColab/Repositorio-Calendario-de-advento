import { motion } from 'framer-motion'
import type { ReactNode } from 'react'
import { Brand, Headline } from '../components/Hero'
import { Ornament } from '../components/Icons'
import { Snowfall } from '../components/Ambient'

/**
 * Moldura dos ecrãs de entrada (login e configuração inicial):
 * à esquerda, o painel verde-escuro com a mensagem do calendário e
 * algumas portas em miniatura; à direita, o formulário.
 */

const MINI_DOORS: { n: number; cls: string; tone: 'deep' | 'pine' | 'mist' }[] = [
  { n: 7, cls: '', tone: 'pine' },
  { n: 15, cls: '', tone: 'deep' },
  { n: 24, cls: 'col-span-2 row-span-2', tone: 'deep' },
  { n: 2, cls: '', tone: 'mist' },
  { n: 11, cls: '', tone: 'deep' },
  { n: 19, cls: '', tone: 'pine' },
  { n: 4, cls: '', tone: 'mist' },
  { n: 9, cls: '', tone: 'pine' },
  { n: 13, cls: '', tone: 'deep' },
]

function MiniDoors() {
  return (
    <div className="grid grid-flow-row-dense auto-rows-[72px] grid-cols-4 gap-2.5" aria-hidden>
      {MINI_DOORS.map((d, i) => (
        <motion.div
          key={d.n}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 + i * 0.07, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className={`relative h-full overflow-hidden rounded-[14px] p-2.5 ${d.cls} ${
            d.tone === 'pine'
              ? 'bg-[linear-gradient(155deg,#3cc0aa,#2a9886)]'
              : d.tone === 'mist'
                ? 'bg-pine-mist'
                : 'border border-white/10 bg-white/[0.04]'
          }`}
        >
          <span
            className={`font-display leading-none ${d.n === 24 ? 'text-6xl' : 'text-2xl'} ${
              d.tone === 'mist' ? 'text-pine-deep/50' : d.tone === 'pine' ? 'text-cream' : 'text-pine-mist/60'
            }`}
          >
            {d.n}
          </span>
          <Ornament
            variant={d.n}
            className={`absolute -bottom-1 -right-1 ${d.n === 24 ? 'h-24 w-20' : 'h-12 w-9'} ${
              d.tone === 'mist' ? 'text-pine/40' : 'text-gold/40'
            }`}
          />
          {d.tone === 'pine' && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-gold" />}
        </motion.div>
      ))}
    </div>
  )
}

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-cream font-sans text-pine-deep antialiased lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Painel de marca */}
      <aside className="relative overflow-hidden bg-pine-deep px-6 pb-9 pt-6 sm:px-10 lg:flex lg:min-h-screen lg:flex-col lg:justify-between lg:px-14 lg:py-12">
        <div className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:repeating-linear-gradient(90deg,#fff_0_1px,transparent_1px_16px)]" />
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-pine/30 blur-3xl" />
        {/* neve a cair sobre o painel */}
        <Snowfall tone="light" />
        <div className="relative">
          <div className="inline-flex rounded-full bg-cream px-2 py-1 pr-3">
            <Brand />
          </div>
        </div>
        <div className="relative mt-8 lg:mt-0">
          <p className="mb-5 text-[11px] font-bold uppercase tracking-[0.3em] text-pine-mist/60 sm:text-xs">
            Calendário de Advento 2026
          </p>
          <Headline size="panel" />
        </div>
        <div className="relative mt-10 hidden max-w-md lg:block">
          <MiniDoors />
        </div>
      </aside>

      {/* Formulário */}
      <main className="flex items-start justify-center px-5 py-10 sm:px-10 sm:py-14 lg:items-center lg:py-12">
        <div className="w-full max-w-[420px]">
          {/* Logótipo Data CoLAB (degradé original sobre fundo claro) */}
          <img
            src={`${import.meta.env.BASE_URL}datacolab-logo.svg`}
            alt="Data CoLAB"
            width={2045}
            height={684}
            className="mb-10 h-11 w-auto sm:mb-12 sm:h-12"
            data-testid="datacolab-logo"
          />
          {children}
        </div>
      </main>
    </div>
  )
}
