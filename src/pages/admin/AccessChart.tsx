import { useState } from 'react'
import type { DailyPoint } from '../../../shared/types'
import { longDate } from './format'
import { dayInfo } from '../../../shared/calendarDays'

/**
 * Evolução diária dos acessos.
 * Barras = utilizadores únicos (participação); linha = total de sessões.
 * As duas medidas aparecem separadas para não contar a mesma pessoa duas vezes.
 */
export function AccessChart({ data, today, totalUsers }: { data: DailyPoint[]; today: string; totalUsers: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 960
  const H = 300
  const pad = { l: 36, r: 12, t: 16, b: 34 }
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const max = Math.max(4, totalUsers, ...data.map((d) => Math.max(d.uniqueUsers, d.sessions)))
  const nice = Math.ceil(max / 4) * 4
  const step = iw / Math.max(1, data.length)
  const bw = Math.max(4, Math.min(26, step * 0.56))
  const x = (i: number) => pad.l + step * i + step / 2
  const y = (v: number) => pad.t + ih - (v / nice) * ih
  const labelEvery = data.length > 40 ? 7 : data.length > 26 ? 2 : 1
  // a linha de sessões termina hoje (os dias futuros ainda não têm dados)
  const past = data.filter((d) => d.date <= today)
  const linePath = past.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.sessions)}`).join(' ')
  const h = hover != null ? data[hover] : null

  return (
    <div className="relative overflow-x-auto">
      <div className="relative min-w-[620px]">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Evolução diária de utilizadores únicos e sessões">
        {/* grelha */}
        {[0, 1, 2, 3, 4].map((k) => {
          const v = (nice / 4) * k
          return (
            <g key={k}>
              <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#193C38" strokeOpacity={k ? 0.08 : 0.2} />
              <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#193C38" fillOpacity="0.5">
                {v}
              </text>
            </g>
          )
        })}
        {/* linha do total de utilizadores */}
        {totalUsers > 0 && (
          <g>
            <line x1={pad.l} x2={W - pad.r} y1={y(totalUsers)} y2={y(totalUsers)} stroke="#A8853F" strokeDasharray="4 5" strokeOpacity="0.7" />
            <text x={W - pad.r} y={y(totalUsers) - 6} textAnchor="end" fontSize="11" fill="#A8853F">
              {totalUsers} registados
            </text>
          </g>
        )}
        {/* barras: utilizadores únicos */}
        {/* fundo dourado suave nos fins de semana e feriados */}
        {data.map((d, i) =>
          dayInfo(d.date).nonWorking ? (
            <rect key={`nw-${d.date}`} x={x(i) - step / 2} y={pad.t} width={step} height={ih} fill="#E5C87D" opacity={0.12} />
          ) : null,
        )}
        {data.map((d, i) => (
          <g key={d.date}>
            <rect
              x={x(i) - bw / 2}
              y={y(d.uniqueUsers)}
              width={bw}
              height={Math.max(0, pad.t + ih - y(d.uniqueUsers))}
              rx={Math.min(5, bw / 3)}
              fill={d.date === today ? '#193C38' : '#32AE99'}
              opacity={hover == null || hover === i ? 1 : 0.45}
            />
            {i % labelEvery === 0 && (
              <text
                x={x(i)}
                y={H - pad.b + 18}
                textAnchor="middle"
                fontSize="11"
                fontWeight={d.date === today ? 700 : 400}
                fill="#193C38"
                fillOpacity={d.date === today ? 1 : 0.55}
              >
                {Number(d.date.slice(8))}
              </text>
            )}
            {/* área de hover */}
            <rect
              x={x(i) - step / 2}
              y={pad.t}
              width={step}
              height={ih + pad.b}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          </g>
        ))}
        {/* linha: sessões */}
        <path d={linePath} fill="none" stroke="#E5C87D" strokeWidth="2.5" strokeLinejoin="round" pointerEvents="none" />
        {past.map((d, i) => (
          <circle key={d.date} cx={x(i)} cy={y(d.sessions)} r={hover === i ? 5 : 3} fill="#fff" stroke="#C9A24F" strokeWidth="2" pointerEvents="none" />
        ))}
      </svg>

      </div>
      {h && hover != null && (
        <div
          className="pointer-events-none absolute top-2 z-10 -translate-x-1/2 rounded-xl bg-pine-deep px-3 py-2 text-xs text-cream shadow-soft"
          style={{ left: `${(x(hover) / W) * 100}%` }}
        >
          <p className="font-semibold">{longDate(h.date)}</p>
          <p className="mt-0.5 text-pine-mist/80">
            {h.uniqueUsers} {h.uniqueUsers === 1 ? 'pessoa' : 'pessoas'} · {h.sessions} {h.sessions === 1 ? 'sessão' : 'sessões'}
          </p>
          {h.adventDay && <p className="text-gold">Dia {h.adventDay} do advento</p>}
          {dayInfo(h.date).holiday && <p className="text-gold">Feriado · {dayInfo(h.date).holiday}</p>}
          {!dayInfo(h.date).holiday && dayInfo(h.date).weekend && <p className="text-gold">Fim de semana</p>}
        </div>
      )}

      <div className="mt-2 flex flex-wrap gap-4 text-xs text-pine-deep/60">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-pine" /> Utilizadores únicos
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-gold" /> Total de sessões
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-pine-deep" /> Hoje
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-gold/40" /> Fim de semana / feriado
        </span>
      </div>
    </div>
  )
}
