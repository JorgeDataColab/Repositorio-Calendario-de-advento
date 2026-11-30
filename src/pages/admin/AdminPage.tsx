import { motion } from 'framer-motion'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ConfirmDialog, Toast } from '../../components/Ambient'
import { Brand } from '../../components/Hero'
import { ArrowIcon, ChartIcon, DownloadIcon, KeyIcon, LogoutIcon, PlusIcon, SearchIcon, TrophyIcon, UsersIcon } from '../../components/Icons'
import { RankingTab } from './RankingTab'
import { api } from '../../lib/api'
import type { AdminUserRow, Me, Overview } from '../../../shared/types'
import { AccessChart } from './AccessChart'
import { HistoryDialog, PasswordDialog, UserFormDialog } from './Dialogs'
import { hm, longDate, pct, shortDate } from './format'
import { dayInfo } from '../../../shared/calendarDays'

type Tab = 'overview' | 'ranking' | 'users' | 'requests'
type ResetRequest = { id: number; createdAt: string; userId: number; name: string; email: string }

const ENGAGEMENT: Record<AdminUserRow['engagement'], { label: string; cls: string; hint: string }> = {
  regular: { label: 'Regular', cls: 'bg-pine/15 text-pine-deep', hint: 'Entrou em pelo menos 60% dos últimos 7 dias' },
  ocasional: { label: 'Ocasional', cls: 'bg-gold/20 text-gold-ink', hint: 'Entra de vez em quando' },
  parou: { label: 'Deixou de aceder', cls: 'bg-red-100 text-red-800', hint: 'Sem entradas há 3 ou mais dias' },
  nunca: { label: 'Nunca entrou', cls: 'bg-pine-deep/[0.07] text-pine-deep/60', hint: 'Ainda não abriu o calendário' },
}

/**
 * Painel de administração: visão geral, utilizadores e pedidos de recuperação.
 * Toda a informação vem de rotas /api/admin/* protegidas no servidor.
 */
export function AdminPage({ me, onBack, onLogout }: { me: Me; onBack: () => void; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('overview')
  const [toast, setToast] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const [pending, setPending] = useState(0)
  const notify = useCallback((m: string) => {
    setToast(m)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 3500)
  }, [])

  return (
    <div className="min-h-screen bg-cream font-sans text-pine-deep antialiased">
      <header className="sticky top-0 z-30 border-b border-pine-deep/10 bg-cream/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <Brand suffix="Administração" />
          <div className="flex items-center gap-1">
            <button type="button" onClick={onBack} data-testid="back-to-calendar" className="flex h-9 items-center gap-2 rounded-full px-3 text-sm font-semibold hover:bg-pine-mist">
              <ArrowIcon dir="left" className="h-4 w-4" />
              <span className="hidden sm:inline">Calendário</span>
            </button>
            <button type="button" onClick={onLogout} aria-label="Terminar sessão" className="flex h-9 items-center gap-2 rounded-full px-3 text-sm font-semibold hover:bg-pine-mist">
              <LogoutIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-5 sm:px-8" aria-label="Secções">
          {(
            [
              ['overview', 'Visão geral', ChartIcon],
              ['ranking', 'Classificação', TrophyIcon],
              ['users', 'Utilizadores', UsersIcon],
              ['requests', 'Pedidos de acesso', KeyIcon],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              data-testid={`tab-${id}`}
              className={`relative flex h-11 shrink-0 items-center gap-2 px-3 text-sm font-semibold transition ${tab === id ? 'text-pine-deep' : 'text-pine-deep/50 hover:text-pine-deep'}`}
            >
              <Icon className="h-4 w-4" />
              {label}
              {id === 'requests' && pending > 0 && <span className="rounded-full bg-gold px-1.5 text-[11px] font-bold text-pine-deep">{pending}</span>}
              {tab === id && <motion.span layoutId="tab-line" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-pine" />}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
        {tab === 'overview' && <OverviewTab onPending={setPending} />}
        {tab === 'ranking' && <RankingTab notify={notify} />}
        {tab === 'users' && <UsersTab me={me} notify={notify} />}
        {tab === 'requests' && <RequestsTab notify={notify} onPending={setPending} />}
      </main>
      <Toast message={toast} />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Visão geral                                                         */
/* ------------------------------------------------------------------ */

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl border border-pine-deep/10 bg-white/70 p-5 sm:p-6 ${className}`}>{children}</section>
}

function Stat({ label, value, sub, dark }: { label: string; value: ReactNode; sub?: ReactNode; dark?: boolean }) {
  return (
    <div className={`rounded-3xl p-5 ${dark ? 'bg-pine-deep text-cream' : 'border border-pine-deep/10 bg-white/70'}`}>
      <p className={`text-[11px] font-bold uppercase tracking-[0.18em] ${dark ? 'text-pine-mist/60' : 'text-pine-deep/50'}`}>{label}</p>
      <p className="mt-2 font-display text-[2.6rem] leading-none tabular-nums">{value}</p>
      {sub && <p className={`mt-2 text-xs ${dark ? 'text-pine-mist/70' : 'text-pine-deep/55'}`}>{sub}</p>}
    </div>
  )
}

const dateInput =
  'h-10 rounded-xl border border-pine-deep/15 bg-white px-3 text-sm text-pine-deep outline-none focus:border-pine focus:ring-4 focus:ring-pine/15'

function OverviewTab({ onPending }: { onPending: (n: number) => void }) {
  const [data, setData] = useState<(Overview & { range: { from: string; to: string } }) | null>(null)
  const [range, setRange] = useState<{ from?: string; to?: string }>({})
  const [day, setDay] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const q = new URLSearchParams()
    if (range.from) q.set('from', range.from)
    if (range.to) q.set('to', range.to)
    if (day) q.set('date', day)
    api<Overview & { range: { from: string; to: string } }>(`/admin/overview?${q}`).then(
      (d) => {
        setData(d)
        onPending(d.stats.pendingResets)
      },
      (e) => setError(e.message),
    )
  }, [range, day, onPending])

  if (error) return <p className="text-sm text-red-800">{error}</p>
  if (!data) return <p className="text-sm text-pine-deep/50">A carregar…</p>
  const { stats, attendance } = data

  return (
    <div className="space-y-6" data-testid="overview">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-pine">Hoje · {longDate(data.today)}</p>
        <h1 className="mt-2 font-display text-[2.2rem] leading-none sm:text-[2.8rem]">Adesão ao calendário</h1>
        <p className="mt-2 text-sm text-pine-deep/55">Métricas de participação de colaboradores (contas com perfil «utilizador»).</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Utilizadores registados" value={stats.totalUsers} sub={`${stats.activeUsers} com conta ativa`} />
        <Stat label="Já acederam" value={stats.everAccessed} sub={`${pct(stats.everAccessed, stats.totalUsers)}% dos registados`} />
        <Stat
          dark
          label="Acessos hoje"
          value={<span data-testid="stat-today-sessions">{stats.accessesToday}</span>}
          sub={
            <>
              <span data-testid="stat-today-unique">{stats.uniqueToday}</span> {stats.uniqueToday === 1 ? 'pessoa diferente' : 'pessoas diferentes'}
            </>
          }
        />
        <Stat label="Utilizadores ativos" value={stats.activeUsers} sub={`${stats.totalUsers - stats.activeUsers} desativados`} />
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">Evolução dos acessos</h2>
            <p className="text-sm text-pine-deep/55">Pessoas diferentes por dia, comparadas com o total de sessões.</p>
          </div>
          <div className="flex w-full items-center gap-2 text-sm sm:w-auto">
            <input type="date" aria-label="De" className={`${dateInput} min-w-0 flex-1 sm:flex-none`} value={range.from ?? data.range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
            <span className="text-pine-deep/40">→</span>
            <input type="date" aria-label="Até" className={`${dateInput} min-w-0 flex-1 sm:flex-none`} value={range.to ?? data.range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
          </div>
        </div>
        <AccessChart data={data.daily} today={data.today} totalUsers={stats.activeUsers} />
      </Card>

      <Card>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">Quem entrou</h2>
            <p className="text-sm text-pine-deep/55">
              <span className="capitalize">{longDate(attendance.date)}</span>
              {dayInfo(attendance.date).holiday && (
                <span className="ml-2 rounded bg-gold/30 px-1.5 py-0.5 text-xs font-semibold text-gold-ink">Feriado · {dayInfo(attendance.date).holiday}</span>
              )}
              {!dayInfo(attendance.date).holiday && dayInfo(attendance.date).weekend && (
                <span className="ml-2 rounded bg-gold/30 px-1.5 py-0.5 text-xs font-semibold text-gold-ink">Fim de semana</span>
              )}
            </p>
          </div>
          <input type="date" aria-label="Dia" data-testid="attendance-date" className={dateInput} value={attendance.date} onChange={(e) => setDay(e.target.value || undefined)} />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div data-testid="entered">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <span className="h-2 w-2 rounded-full bg-pine" /> Entraram ({attendance.entered.length})
            </p>
            {attendance.entered.length === 0 ? (
              <p className="rounded-xl bg-cream px-4 py-4 text-sm text-pine-deep/50">Ninguém entrou neste dia.</p>
            ) : (
              <ul className="divide-y divide-pine-deep/10 rounded-xl bg-cream">
                {attendance.entered.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{u.name}</span>
                      <span className="block truncate text-xs text-pine-deep/50">{u.email}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-pine-deep/60">
                      {hm(u.firstTime)}
                      {u.sessions > 1 && <span className="ml-1 text-pine-deep/40">· {u.sessions} sessões</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div data-testid="missing">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <span className="h-2 w-2 rounded-full bg-gold" /> Ainda não entraram ({attendance.missing.length})
            </p>
            {attendance.missing.length === 0 ? (
              <p className="rounded-xl bg-cream px-4 py-4 text-sm text-pine-deep/50">Toda a gente entrou. 🎉</p>
            ) : (
              <ul className="divide-y divide-pine-deep/10 rounded-xl bg-cream">
                {attendance.missing.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{u.name}</span>
                      <span className="block truncate text-xs text-pine-deep/50">{u.email}</span>
                    </span>
                    <span className="shrink-0 text-xs text-pine-deep/50">{u.lastAccessDate ? `última: ${shortDate(u.lastAccessDate)}` : 'nunca entrou'}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Utilizadores                                                        */
/* ------------------------------------------------------------------ */

function UsersTab({ me, notify }: { me: Me; notify: (m: string) => void }) {
  const [rows, setRows] = useState<AdminUserRow[] | null>(null)
  const [range, setRange] = useState<{ from: string; to: string } | null>(null)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<{ from?: string; to?: string }>({})
  const [engagement, setEngagement] = useState<'' | AdminUserRow['engagement']>('')
  const [editing, setEditing] = useState<AdminUserRow | null | 'new'>(null)
  const [pwUser, setPwUser] = useState<AdminUserRow | null>(null)
  const [history, setHistory] = useState<AdminUserRow | null>(null)
  const [confirm, setConfirm] = useState<{ title: string; body: string; label: string; run: () => Promise<void> } | null>(null)

  const load = useCallback(async () => {
    const p = new URLSearchParams()
    if (q.trim()) p.set('q', q.trim())
    if (filter.from) p.set('from', filter.from)
    if (filter.to) p.set('to', filter.to)
    const d = await api<{ users: AdminUserRow[]; range: { from: string; to: string } }>(`/admin/users?${p}`)
    setRows(d.users)
    setRange(d.range)
  }, [q, filter])

  useEffect(() => {
    const t = window.setTimeout(() => load().catch((e) => notify(e.message)), 200)
    return () => window.clearTimeout(t)
  }, [load, notify])

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn()
      notify(msg)
      await load()
    } catch (e) {
      notify((e as Error).message)
    }
  }

  const visible = (rows ?? []).filter((r) => !engagement || r.engagement === engagement)
  const exportHref = `/api/admin/export/access.csv?${new URLSearchParams({ ...(range ?? {}) })}`

  return (
    <div className="space-y-5" data-testid="users">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[2.2rem] leading-none sm:text-[2.6rem]">Utilizadores</h1>
          <p className="mt-2 text-sm text-pine-deep/55">Monitorização de acessos e gestão de contas.</p>
        </div>
        <div className="flex gap-2">
          {!import.meta.env.VITE_PREVIEW && (
          <a href={exportHref} className="flex h-11 items-center gap-2 rounded-full border border-pine-deep/15 px-4 text-sm font-semibold hover:bg-pine-mist">
            <DownloadIcon className="h-4 w-4" /> <span className="hidden sm:inline">Exportar CSV</span>
          </a>
          )}
          <button type="button" onClick={() => setEditing('new')} data-testid="new-user" className="flex h-11 items-center gap-2 rounded-full bg-pine-deep px-5 text-sm font-semibold text-cream hover:bg-pine">
            <PlusIcon className="h-4 w-4" strokeWidth={2} /> Novo utilizador
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-pine-deep/40" />
          <input
            type="search"
            placeholder="Pesquisar por nome, email ou utilizador"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            data-testid="search"
            className="h-10 w-full rounded-xl border border-pine-deep/15 bg-white pl-10 pr-3 text-sm outline-none focus:border-pine focus:ring-4 focus:ring-pine/15"
          />
        </label>
        <div className="flex w-full items-center gap-2 text-sm sm:w-auto">
          <span className="text-pine-deep/50">Período</span>
          <input type="date" aria-label="De" className={`${dateInput} min-w-0 flex-1 sm:flex-none`} value={filter.from ?? range?.from ?? ''} onChange={(e) => setFilter((f) => ({ ...f, from: e.target.value }))} />
          <span className="text-pine-deep/40">→</span>
          <input type="date" aria-label="Até" className={`${dateInput} min-w-0 flex-1 sm:flex-none`} value={filter.to ?? range?.to ?? ''} onChange={(e) => setFilter((f) => ({ ...f, to: e.target.value }))} />
        </div>
        <select
          aria-label="Participação"
          value={engagement}
          onChange={(e) => setEngagement(e.target.value as typeof engagement)}
          className={`${dateInput} pr-8`}
          data-testid="engagement-filter"
        >
          <option value="">Toda a participação</option>
          {Object.entries(ENGAGEMENT).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-3xl border border-pine-deep/10 bg-white/70">
        <table className="w-full min-w-[1080px] text-left text-sm">
          <thead>
            <tr className="border-b border-pine-deep/10 text-[11px] font-bold uppercase tracking-[0.14em] text-pine-deep/50">
              <th className="px-5 py-3">Utilizador</th>
              <th className="px-3 py-3">Estado</th>
              <th className="px-3 py-3">Último acesso</th>
              <th className="px-3 py-3 text-right">Acessos</th>
              <th className="px-3 py-3 text-right">Dias no período</th>
              <th className="px-3 py-3">Participação</th>
              <th className="px-5 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {rows === null && (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-pine-deep/50">
                  A carregar…
                </td>
              </tr>
            )}
            {rows && visible.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-pine-deep/50">
                  Nenhum utilizador corresponde à pesquisa.
                </td>
              </tr>
            )}
            {visible.map((u) => (
              <tr key={u.id} className="border-b border-pine-deep/[0.06] last:border-0 hover:bg-pine-mist/40" data-testid={`row-${u.email}`}>
                <td className="px-5 py-3">
                  <button type="button" onClick={() => setHistory(u)} className="text-left">
                    <span className="block font-semibold text-pine-deep hover:underline">{u.name}</span>
                    <span className="block text-xs text-pine-deep/50">
                      {u.email}
                      {u.username && ` · @${u.username}`}
                    </span>
                  </button>
                </td>
                <td className="px-3 py-3">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${u.active ? 'text-pine-deep' : 'text-pine-deep/40'}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${u.active ? 'bg-pine' : 'bg-pine-deep/30'}`} />
                    {u.active ? 'Ativo' : 'Desativado'}
                  </span>
                  {u.role === 'admin' && <span className="ml-2 rounded-full bg-pine-deep px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cream">Admin</span>}
                  {u.selfRegistered && (
                    <span title="Conta criada pelo próprio colaborador" className="mt-1 block text-[11px] font-medium text-pine-deep/45">
                      registo próprio
                    </span>
                  )}
                </td>
                <td className="px-3 py-3 tabular-nums">
                  {u.lastAccessDate ? (
                    <>
                      <span className="block">{shortDate(u.lastAccessDate)}</span>
                      <span className="block text-xs text-pine-deep/50">{hm(u.lastAccessTime)}</span>
                    </>
                  ) : (
                    <span className="text-pine-deep/40">—</span>
                  )}
                </td>
                <td className="px-3 py-3 text-right font-semibold tabular-nums">{u.totalAccesses}</td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {u.daysAccessed}
                  <span className="text-pine-deep/40">/{u.daysInRange}</span>
                </td>
                <td className="px-3 py-3">
                  <span title={ENGAGEMENT[u.engagement].hint} className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${ENGAGEMENT[u.engagement].cls}`}>
                    {ENGAGEMENT[u.engagement].label}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <div className="flex justify-end gap-1 text-xs font-semibold">
                    <RowBtn onClick={() => setHistory(u)}>Histórico</RowBtn>
                    <RowBtn onClick={() => setEditing(u)}>Editar</RowBtn>
                    <RowBtn onClick={() => setPwUser(u)}>Palavra-passe</RowBtn>
                    {u.id !== me.id && (
                      <>
                        <RowBtn
                          onClick={() =>
                            setConfirm(
                              u.role === 'admin'
                                ? {
                                    title: `Tornar ${u.name} colaborador?`,
                                    body: 'Deixa de ter acesso à administração. A sessão atual termina e passa a entrar como colaborador.',
                                    label: 'Tornar colaborador',
                                    run: () => act(() => api(`/admin/users/${u.id}`, { method: 'PATCH', body: { role: 'user' } }), `${u.name} é agora colaborador.`),
                                  }
                                : {
                                    title: `Tornar ${u.name} administrador?`,
                                    body: 'Passa a ter acesso total ao painel: ver acessos, gerir contas e palavras-passe. A sessão atual termina e na próxima entrada já é administrador.',
                                    label: 'Tornar administrador',
                                    run: () => act(() => api(`/admin/users/${u.id}`, { method: 'PATCH', body: { role: 'admin' } }), `${u.name} é agora administrador.`),
                                  },
                            )
                          }
                        >
                          {u.role === 'admin' ? 'Tornar colaborador' : 'Tornar admin'}
                        </RowBtn>
                        <RowBtn
                          onClick={() =>
                            u.active
                              ? setConfirm({
                                  title: `Desativar ${u.name}?`,
                                  body: 'A pessoa deixa de conseguir entrar e as sessões abertas terminam. O histórico mantém-se e podes reativar a conta a qualquer momento.',
                                  label: 'Desativar',
                                  run: () => act(() => api(`/admin/users/${u.id}`, { method: 'PATCH', body: { active: false } }), 'Conta desativada.'),
                                })
                              : act(() => api(`/admin/users/${u.id}`, { method: 'PATCH', body: { active: true } }), 'Conta reativada.')
                          }
                        >
                          {u.active ? 'Desativar' : 'Ativar'}
                        </RowBtn>
                        <RowBtn
                          danger
                          onClick={() =>
                            setConfirm({
                              title: `Eliminar ${u.name}?`,
                              body: 'A conta e todo o seu histórico de acessos são apagados definitivamente. Se só queres impedir o acesso, desativa a conta.',
                              label: 'Eliminar',
                              run: () => act(() => api(`/admin/users/${u.id}`, { method: 'DELETE' }), 'Conta eliminada.'),
                            })
                          }
                        >
                          Eliminar
                        </RowBtn>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <UserFormDialog
        open={editing !== null}
        user={editing === 'new' ? null : editing}
        isSelf={editing !== null && editing !== 'new' && editing.id === me.id}
        onClose={() => setEditing(null)}
        onSaved={(m) => {
          setEditing(null)
          notify(m)
          load()
        }}
      />
      <PasswordDialog
        open={pwUser !== null}
        user={pwUser}
        onClose={() => setPwUser(null)}
        onSaved={(m) => {
          setPwUser(null)
          notify(m)
        }}
      />
      <HistoryDialog user={history} onClose={() => setHistory(null)} />
      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ''}
        body={confirm?.body ?? ''}
        confirmLabel={confirm?.label ?? ''}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const c = confirm
          setConfirm(null)
          await c?.run()
        }}
      />
    </div>
  )
}

function RowBtn({ children, onClick, danger }: { children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`whitespace-nowrap rounded-full px-2.5 py-1.5 transition ${danger ? 'text-red-700 hover:bg-red-50' : 'text-pine-deep hover:bg-pine-mist'}`}>
      {children}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Pedidos de recuperação de palavra-passe                            */
/* ------------------------------------------------------------------ */

function RequestsTab({ notify, onPending }: { notify: (m: string) => void; onPending: (n: number) => void }) {
  const [list, setList] = useState<ResetRequest[] | null>(null)
  const [pwUser, setPwUser] = useState<{ id: number; name: string; email: string } | null>(null)
  const load = useCallback(async () => {
    const d = await api<{ requests: ResetRequest[] }>('/admin/reset-requests')
    setList(d.requests)
    onPending(d.requests.length)
  }, [onPending])
  useEffect(() => {
    load().catch((e) => notify(e.message))
  }, [load, notify])

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[2.2rem] leading-none sm:text-[2.6rem]">Pedidos de acesso</h1>
        <p className="mt-2 text-sm text-pine-deep/55">Pedidos feitos em «Esqueceste-te da palavra-passe?». Define uma nova palavra-passe e entrega-a à pessoa.</p>
      </div>
      {list && list.length === 0 && <Card className="text-sm text-pine-deep/55">Não há pedidos pendentes.</Card>}
      <div className="space-y-2">
        {list?.map((r) => (
          <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3 !py-4">
            <div>
              <p className="font-semibold">{r.name}</p>
              <p className="text-xs text-pine-deep/50">
                {r.email} · pedido a {shortDate(r.createdAt.slice(0, 10))}, {r.createdAt.slice(11, 16)} UTC
              </p>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                className="h-10 rounded-full px-4 text-sm font-semibold hover:bg-pine-mist"
                onClick={async () => {
                  await api(`/admin/reset-requests/${r.id}/dismiss`, { method: 'POST', body: {} })
                  notify('Pedido ignorado.')
                  load()
                }}
              >
                Ignorar
              </button>
              <button type="button" onClick={() => setPwUser({ id: r.userId, name: r.name, email: r.email })} className="h-10 rounded-full bg-pine-deep px-4 text-sm font-semibold text-cream hover:bg-pine">
                Definir nova palavra-passe
              </button>
            </div>
          </Card>
        ))}
      </div>
      <PasswordDialog
        open={pwUser !== null}
        user={pwUser}
        onClose={() => setPwUser(null)}
        onSaved={(m) => {
          setPwUser(null)
          notify(m)
          load()
        }}
      />
    </div>
  )
}
