import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Alert, Field, PrimaryButton } from '../../components/Form'
import { CloseIcon } from '../../components/Icons'
import { api, ApiError } from '../../lib/api'
import type { AccessEntry, AdminUserRow, Role } from '../../../shared/types'
import { generatePassword, hm, longDate, shortDate } from './format'
import { ADVENT_DAYS } from '../../../shared/calendarDays'

/** Janela modal base do painel. */
export function Dialog({
  open,
  title,
  subtitle,
  onClose,
  children,
  wide,
}: {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-pine-deep/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ y: 30, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            className={`relative max-h-[92vh] w-full overflow-y-auto rounded-[24px] bg-cream p-6 shadow-soft sm:p-7 ${wide ? 'max-w-2xl' : 'max-w-md'}`}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-[1.6rem] leading-tight text-pine-deep">{title}</h3>
                {subtitle && <p className="mt-1 text-sm text-pine-deep/60">{subtitle}</p>}
              </div>
              <button type="button" onClick={onClose} aria-label="Fechar" className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-pine-mist">
                <CloseIcon className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Criar ou editar um utilizador. */
export function UserFormDialog({
  open,
  user,
  onClose,
  onSaved,
  isSelf,
}: {
  open: boolean
  user: AdminUserRow | null
  onClose: () => void
  onSaved: (msg: string) => void
  isSelf: boolean
}) {
  const editing = Boolean(user)
  const blank = { name: '', email: '', username: '', role: 'user' as Role, password: '' }
  const [form, setForm] = useState(blank)
  const [error, setError] = useState<{ msg: string; field?: string } | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    setForm(user ? { name: user.name, email: user.email, username: user.username ?? '', role: user.role, password: '' } : { ...blank, password: generatePassword() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user])

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const fe = (k: string) => (error?.field === k ? error.msg : null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (editing) {
        await api(`/admin/users/${user!.id}`, {
          method: 'PATCH',
          body: { name: form.name, email: form.email, username: form.username, ...(isSelf ? {} : { role: form.role }) },
        })
        onSaved('Dados atualizados.')
      } else {
        await api('/admin/users', { method: 'POST', body: form })
        onSaved(`Conta criada para ${form.name}. Entrega-lhe a palavra-passe por um canal seguro.`)
      }
    } catch (err) {
      const ae = err as ApiError
      setError({ msg: ae.message, field: ae.field })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={editing ? 'Editar utilizador' : 'Novo utilizador'} subtitle={editing ? user!.email : 'O registo é feito apenas pelo administrador.'}>
      <form onSubmit={submit} noValidate className="space-y-4" data-testid="user-form">
        {error && !error.field && <Alert>{error.msg}</Alert>}
        <Field label="Nome" value={form.name} onChange={set('name')} error={fe('name')} autoFocus />
        <Field label="Email" type="email" placeholder="nome@datacolab.pt" value={form.email} onChange={set('email')} error={fe('email')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome de utilizador" hint="Opcional" value={form.username} onChange={set('username')} error={fe('username')} autoCapitalize="none" />
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-pine-deep" htmlFor="role">
              Perfil
            </label>
            <select
              id="role"
              value={form.role}
              onChange={set('role')}
              disabled={isSelf}
              className="h-12 w-full rounded-xl border border-pine-deep/15 bg-white px-3 text-[15px] text-pine-deep outline-none focus:border-pine focus:ring-4 focus:ring-pine/15 disabled:opacity-60"
            >
              <option value="user">Utilizador</option>
              <option value="admin">Administrador</option>
            </select>
          </div>
        </div>
        {!editing && (
          <div>
            <Field
              label="Palavra-passe inicial"
              type="password"
              value={form.password}
              onChange={set('password')}
              error={fe('password')}
              hint="Gerada automaticamente. Podes alterá-la (mínimo 10 caracteres, letras e números)."
              autoComplete="new-password"
            />
            <PasswordTools value={form.password} onGenerate={() => setForm((f) => ({ ...f, password: generatePassword() }))} />
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="h-12 rounded-full px-5 text-sm font-semibold hover:bg-pine-mist">
            Cancelar
          </button>
          <PrimaryButton type="submit" loading={loading}>
            {editing ? 'Guardar' : 'Criar conta'}
          </PrimaryButton>
        </div>
      </form>
    </Dialog>
  )
}

function PasswordTools({ value, onGenerate }: { value: string; onGenerate: () => void }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="mt-2 flex gap-3 text-[13px] font-semibold text-pine">
      <button type="button" onClick={onGenerate} className="hover:underline">
        Gerar outra
      </button>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          } catch {
            /* sem acesso à área de transferência */
          }
        }}
        className="hover:underline"
      >
        {copied ? 'Copiada ✓' : 'Copiar'}
      </button>
    </div>
  )
}

/** Definir uma nova palavra-passe para um utilizador. */
export function PasswordDialog({
  open,
  user,
  onClose,
  onSaved,
}: {
  open: boolean
  user: { id: number; name: string; email: string } | null
  onClose: () => void
  onSaved: (msg: string) => void
}) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (open) {
      setPassword(generatePassword())
      setError(null)
    }
  }, [open])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await api(`/admin/users/${user!.id}/password`, { method: 'PUT', body: { password } })
      onSaved(`Palavra-passe de ${user!.name} alterada. As sessões abertas foram terminadas.`)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Definir palavra-passe" subtitle={user ? `${user.name} · ${user.email}` : undefined}>
      <form onSubmit={submit} noValidate className="space-y-4" data-testid="password-form">
        <Field label="Nova palavra-passe" type="password" value={password} onChange={(e) => setPassword(e.target.value)} error={error} autoComplete="new-password" />
        <PasswordTools value={password} onGenerate={() => setPassword(generatePassword())} />
        <Alert tone="info">A palavra-passe é guardada de forma cifrada (hash) e não pode ser consultada depois. Copia-a agora e entrega-a por um canal seguro.</Alert>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="h-12 rounded-full px-5 text-sm font-semibold hover:bg-pine-mist">
            Cancelar
          </button>
          <PrimaryButton type="submit" loading={loading}>
            Guardar palavra-passe
          </PrimaryButton>
        </div>
      </form>
    </Dialog>
  )
}

/** Histórico individual de acessos. */
export function HistoryDialog({ user, onClose }: { user: AdminUserRow | null; onClose: () => void }) {
  const [data, setData] = useState<{ entries: AccessEntry[]; openedDoors: number[] } | null>(null)
  useEffect(() => {
    if (!user) return
    setData(null)
    api<{ entries: AccessEntry[]; openedDoors: number[] }>(`/admin/users/${user.id}/history`).then(setData, () => setData({ entries: [], openedDoors: [] }))
  }, [user])

  const byDate = new Map<string, AccessEntry[]>()
  data?.entries.forEach((e) => byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]))
  const adventDays = new Set(data?.entries.map((e) => e.adventDay).filter(Boolean))

  return (
    <Dialog open={Boolean(user)} onClose={onClose} title={user?.name ?? ''} subtitle={user ? `${user.email} · conta criada a ${shortDate(user.createdAt.slice(0, 10))}` : undefined} wide>
      {!data ? (
        <p className="py-8 text-center text-sm text-pine-deep/50">A carregar…</p>
      ) : (
        <div data-testid="history">
          <div className="grid grid-cols-3 gap-3">
            <Mini label="Sessões" value={data.entries.length} />
            <Mini label="Dias com acesso" value={byDate.size} />
            <Mini label="Janelas abertas" value={`${data.openedDoors.length}/${ADVENT_DAYS}`} />
          </div>

          <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.2em] text-pine-deep/50">Presença nos dias do advento</p>
          <div className="mt-2 grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5">
            {Array.from({ length: ADVENT_DAYS }, (_, i) => i + 1).map((d) => (
              <div
                key={d}
                title={`${d} de dezembro`}
                className={`grid aspect-square place-items-center rounded-md text-[11px] font-semibold ${
                  adventDays.has(d) ? 'bg-pine text-cream' : 'bg-pine-deep/[0.06] text-pine-deep/40'
                }`}
              >
                {d}
              </div>
            ))}
          </div>

          <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.2em] text-pine-deep/50">Registo de entradas</p>
          {byDate.size === 0 ? (
            <p className="mt-3 rounded-xl bg-white/70 px-4 py-5 text-sm text-pine-deep/60">Ainda não há entradas registadas.</p>
          ) : (
            <ul className="mt-2 divide-y divide-pine-deep/10 rounded-xl bg-white/70">
              {[...byDate.entries()].map(([date, list]) => (
                <li key={date} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="font-semibold capitalize text-pine-deep">{longDate(date)}</span>
                  <span className="text-right text-pine-deep/60">
                    {list.map((e) => hm(e.time)).join(' · ')}
                    {list[0].adventDay && <span className="ml-2 rounded-full bg-gold/20 px-2 py-0.5 text-[11px] font-semibold text-gold-ink">dia {list[0].adventDay}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Dialog>
  )
}

function Mini({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl bg-white/70 p-3">
      <p className="text-[11px] font-semibold text-pine-deep/50">{label}</p>
      <p className="font-display text-2xl text-pine-deep">{value}</p>
    </div>
  )
}

/** O próprio utilizador altera a sua palavra-passe. */
export function MyPasswordDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (m: string) => void }) {
  const [form, setForm] = useState({ current: '', password: '', confirm: '' })
  const [error, setError] = useState<{ msg: string; field?: string } | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (open) {
      setForm({ current: '', password: '', confirm: '' })
      setError(null)
    }
  }, [open])
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const fe = (k: string) => (error?.field === k ? error.msg : null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (form.password !== form.confirm) return setError({ msg: 'As palavras-passe não coincidem.', field: 'confirm' })
    setLoading(true)
    try {
      await api('/auth/password', { method: 'POST', body: { current: form.current, password: form.password } })
      onSaved('Palavra-passe alterada.')
    } catch (err) {
      const ae = err as ApiError
      setError({ msg: ae.message, field: ae.field })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Alterar palavra-passe">
      <form onSubmit={submit} noValidate className="space-y-4">
        {error && !error.field && <Alert>{error.msg}</Alert>}
        <Field label="Palavra-passe atual" type="password" value={form.current} onChange={set('current')} error={fe('current')} autoComplete="current-password" autoFocus />
        <Field label="Nova palavra-passe" type="password" value={form.password} onChange={set('password')} error={fe('password')} hint="Mínimo 10 caracteres, com letras e números." autoComplete="new-password" />
        <Field label="Confirmar nova palavra-passe" type="password" value={form.confirm} onChange={set('confirm')} error={fe('confirm')} autoComplete="new-password" />
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="h-12 rounded-full px-5 text-sm font-semibold hover:bg-pine-mist">
            Cancelar
          </button>
          <PrimaryButton type="submit" loading={loading}>
            Guardar
          </PrimaryButton>
        </div>
      </form>
    </Dialog>
  )
}
