import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { DownloadIcon, SearchIcon } from '../../components/Icons'
import { api } from '../../lib/api'
import type { RankingDay, RankingResponse, RankingRow } from '../../../shared/types'
import { ADVENT_DAYS, adventDayInfo } from '../../../shared/calendarDays'

/**
 * Classificação dos colaboradores por pontos:
 *  1 ponto por cada dia do advento em que entrou + 1 ponto por cada card aberta.
 * Mostra também, dia a dia, quem participou.
 */
export function RankingTab({ notify }: { notify: (m: string) => void }) {
  const [data, setData] = useState<RankingResponse | null>(null)
  const [q, setQ] = useState('')
  const [onlyAll, setOnlyAll] = useState(false)

  useEffect(() => {
    api<RankingResponse>('/admin/ranking').then(setData, (e) => notify(e.message))
  }, [notify])

  if (!data) return <p className="text-sm text-pine-deep/50">A carregar…</p>
  const { rows, elapsedDays, maxPoints } = data
  const allDaysCount = rows.filter((r) => r.allDays).length
  const term = q.trim().toLowerCase()
  const visible = rows.filter((r) => (!onlyAll || r.allDays) && (!term || `${r.name} ${r.email}`.toLowerCase().includes(term)))
  const podium = rows.filter((r) => r.points > 0).slice(0, 3)

  return (
    <div className="space-y-6" data-testid="ranking">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[2.2rem] leading-none sm:text-[2.6rem]">Classificação</h1>
          <p className="mt-2 max-w-2xl text-sm text-pine-deep/60">
            <strong className="text-pine-deep">1 ponto</strong> por cada dia em que a pessoa entrou no calendário e{' '}
            <strong className="text-pine-deep">1 ponto</strong> por cada card que abriu.{' '}
            {elapsedDays > 0
              ? `Até hoje (dia ${elapsedDays}) é possível somar ${maxPoints} pontos; no fim do calendário, ${ADVENT_DAYS * 2}.`
              : 'A pontuação começa a contar a 1 de dezembro.'}
          </p>
        </div>
        {!import.meta.env.VITE_PREVIEW && (
        <a
          href="/api/admin/export/ranking.csv"
          className="flex h-11 items-center gap-2 rounded-full border border-pine-deep/15 px-4 text-sm font-semibold hover:bg-pine-mist"
        >
          <DownloadIcon className="h-4 w-4" /> Exportar classificação
        </a>
        )}
      </div>

      {/* Pódio */}
      {podium.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3" data-testid="podium">
          {podium.map((r, i) => (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
              className={`relative overflow-hidden rounded-3xl p-5 ${
                r.rank === 1 ? 'bg-pine-deep text-cream' : 'border border-pine-deep/10 bg-white/70'
              }`}
            >
              {r.rank === 1 && (
                <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:repeating-linear-gradient(90deg,#fff_0_1px,transparent_1px_14px)]" />
              )}
              <div className="relative flex items-start justify-between gap-3">
                <span
                  className={`grid h-10 w-10 place-items-center rounded-full font-display text-xl ${
                    r.rank === 1 ? 'bg-gold text-pine-deep' : r.rank === 2 ? 'bg-pine text-cream' : 'bg-pine-mist text-pine-deep'
                  }`}
                >
                  {r.rank}
                </span>
                <span className="text-right">
                  <span className="block font-display text-[2.4rem] leading-none tabular-nums">{r.points}</span>
                  <span className={`text-xs ${r.rank === 1 ? 'text-pine-mist/70' : 'text-pine-deep/50'}`}>pontos</span>
                </span>
              </div>
              <p className="relative mt-4 truncate font-semibold">{r.name}</p>
              <p className={`relative text-xs ${r.rank === 1 ? 'text-pine-mist/70' : 'text-pine-deep/55'}`}>
                {r.entries} {r.entries === 1 ? 'dia' : 'dias'} · {r.cards} {r.cards === 1 ? 'card' : 'cards'}
                {r.allDays && ' · todos os dias úteis'}
              </p>
            </motion.div>
          ))}
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-pine-deep/40" />
          <input
            type="search"
            placeholder="Pesquisar pessoa"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-10 w-full rounded-xl border border-pine-deep/15 bg-white pl-10 pr-3 text-sm outline-none focus:border-pine focus:ring-4 focus:ring-pine/15"
          />
        </label>
        <button
          type="button"
          role="switch"
          aria-checked={onlyAll}
          onClick={() => setOnlyAll((v) => !v)}
          data-testid="only-all-days"
          className={`flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition ${
            onlyAll ? 'border-pine bg-pine text-cream' : 'border-pine-deep/15 hover:bg-pine-mist'
          }`}
        >
          Entraram todos os dias úteis
          <span className={`rounded-full px-1.5 text-xs ${onlyAll ? 'bg-cream/20' : 'bg-pine-deep/10'}`}>{allDaysCount}</span>
        </button>
      </div>

      {/* Tabela */}
      <div className="overflow-x-auto rounded-3xl border border-pine-deep/10 bg-white/70">
        <table className="w-full min-w-[1080px] text-left text-sm">
          <thead>
            <tr className="border-b border-pine-deep/10 text-[11px] font-bold uppercase tracking-[0.14em] text-pine-deep/50">
              <th className="w-14 px-5 py-3">Pos.</th>
              <th className="px-3 py-3">Pessoa</th>
              <th className="px-3 py-3 text-right">Pontos</th>
              <th className="px-3 py-3 text-right">Dias</th>
              <th className="px-3 py-3 text-right">Cards</th>
              <th className="px-5 py-3">Participação dia a dia (1–26 dez · dourado = fim de semana/feriado)</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-pine-deep/50">
                  {onlyAll ? 'Ainda ninguém entrou em todos os dias úteis.' : 'Sem resultados.'}
                </td>
              </tr>
            )}
            {visible.map((r) => (
              <RankRow key={r.id} r={r} elapsed={elapsedDays} />
            ))}
          </tbody>
        </table>
      </div>

      <Legend />
    </div>
  )
}

function RankRow({ r, elapsed }: { r: RankingRow; elapsed: number }) {
  return (
    <tr className="border-b border-pine-deep/[0.06] last:border-0 hover:bg-pine-mist/40" data-testid={`rank-${r.email}`}>
      <td className="px-5 py-3 font-display text-xl tabular-nums text-pine-deep/70">{r.rank}</td>
      <td className="px-3 py-3">
        <span className="block font-semibold">
          {r.name}
          {r.allDays && (
            <span className="ml-2 whitespace-nowrap rounded-full bg-gold/25 px-2 py-0.5 text-[11px] font-semibold text-gold-ink">todos os dias úteis</span>
          )}
          {!r.active && <span className="ml-2 text-[11px] font-semibold text-pine-deep/40">desativado</span>}
        </span>
        <span className="block text-xs text-pine-deep/50">{r.email}</span>
      </td>
      <td className="px-3 py-3 text-right font-display text-2xl tabular-nums" data-testid="points">
        {r.points}
      </td>
      <td className="px-3 py-3 text-right tabular-nums">
        {r.entries}
        <span className="text-pine-deep/40">/{elapsed}</span>
      </td>
      <td className="px-3 py-3 text-right tabular-nums">
        {r.cards}
        <span className="text-pine-deep/40">/{elapsed}</span>
      </td>
      <td className="px-5 py-3">
        <div className="flex gap-[3px]">
          {r.days.map((d) => (
            <DayCell key={d.day} d={d} future={d.day > elapsed} />
          ))}
        </div>
      </td>
    </tr>
  )
}

function DayCell({ d, future }: { d: RankingDay; future: boolean }) {
  const pts = Number(d.entered) + Number(d.card)
  const info = adventDayInfo(d.day)
  const kind = info.holiday ? ` · feriado (${info.holiday})` : info.weekend ? ` · ${info.weekday}` : ''
  const cls = future
    ? 'border border-dashed border-pine-deep/15 text-pine-deep/25'
    : d.entered && d.card
      ? 'bg-pine text-cream'
      : d.entered
        ? 'bg-pine-mist text-pine-deep ring-1 ring-inset ring-pine/40'
        : d.card
          ? 'bg-gold/30 text-gold-ink'
          : 'bg-pine-deep/[0.06] text-pine-deep/35'
  const title = future
    ? `${d.day} dez${kind} · ainda não chegou`
    : `${d.day} dez${kind} · ${d.entered ? 'entrou' : 'não entrou'} · ${d.card ? 'abriu a card' : 'card por abrir'} · ${pts} ${pts === 1 ? 'ponto' : 'pontos'}`
  return (
    <span className="flex shrink-0 flex-col items-center gap-[3px]">
      <span title={title} className={`grid h-6 w-6 place-items-center rounded-[6px] text-[10px] font-semibold ${cls}`}>
        {d.day}
      </span>
      {/* marca dourada por baixo dos fins de semana e feriados */}
      <span className={`h-[3px] w-3 rounded-full ${info.nonWorking ? 'bg-gold' : 'bg-transparent'}`} />
    </span>
  )
}

function Legend() {
  const item = (cls: string, label: string) => (
    <span className="flex items-center gap-1.5">
      <span className={`h-3.5 w-3.5 rounded-[4px] ${cls}`} /> {label}
    </span>
  )
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-pine-deep/60">
      {item('bg-pine', 'Entrou e abriu a card (2 pontos)')}
      {item('bg-pine-mist ring-1 ring-inset ring-pine/40', 'Entrou, card por abrir (1 ponto)')}
      {item('bg-gold/30', 'Card aberta noutro dia (1 ponto)')}
      {item('bg-pine-deep/[0.06]', 'Não participou')}
      {item('border border-dashed border-pine-deep/20', 'Ainda não chegou')}
      <span className="flex items-center gap-1.5">
        <span className="h-[3px] w-3.5 rounded-full bg-gold" /> Fim de semana ou feriado (não conta como falta em «todos os dias úteis»)
      </span>
    </div>
  )
}
