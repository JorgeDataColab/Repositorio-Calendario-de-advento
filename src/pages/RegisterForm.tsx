import { motion } from 'framer-motion'
import { useState, type FormEvent } from 'react'
import { Alert, Field, PrimaryButton } from '../components/Form'
import { ArrowIcon } from '../components/Icons'
import { api, ApiError } from '../lib/api'
import type { Me } from '../../shared/types'

/**
 * Registo próprio de colaboradores.
 * A conta é criada sempre com o perfil «colaborador»; só um administrador a
 * pode promover. No fim, a pessoa entra logo no calendário.
 */
export function RegisterForm({ domains, onDone, onBack }: { domains: string[]; onDone: (me: Me) => void; onBack: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState<{ msg: string; field?: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const fe = (k: string) => (error?.field === k ? error.msg : null)
  const domainHint = domains.length ? domains.map((d) => `@${d}`).join(' ou ') : null

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!form.name.trim()) return setError({ msg: 'Indica o teu nome.', field: 'name' })
    if (!form.email.trim()) return setError({ msg: 'Indica o teu email.', field: 'email' })
    if (domains.length && !domains.some((d) => form.email.trim().toLowerCase().endsWith(`@${d}`)))
      return setError({ msg: `Usa o teu email ${domainHint}.`, field: 'email' })
    if (form.password !== form.confirm) return setError({ msg: 'As palavras-passe não coincidem.', field: 'confirm' })
    setLoading(true)
    try {
      const { user } = await api<{ user: Me }>('/auth/register', {
        method: 'POST',
        body: { name: form.name, email: form.email, password: form.password },
      })
      onDone(user)
    } catch (err) {
      const ae = err as ApiError
      setError({ msg: ae.message, field: ae.field })
    } finally {
      setLoading(false)
    }
  }

  return (
    <motion.form
      key="register"
      onSubmit={submit}
      noValidate
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -16 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-4"
      data-testid="register-form"
    >
      <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm font-semibold text-pine-deep/60 hover:text-pine-deep">
        <ArrowIcon dir="left" className="h-4 w-4" /> Já tenho conta
      </button>
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-pine">Primeira vez?</p>
        <h2 className="mt-2 font-display text-[2.2rem] leading-none sm:text-[2.6rem]">Criar conta</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-pine-deep/65">
          Regista-te com o teu email{domainHint ? ` ${domainHint}` : ''} para abrires o calendário.
        </p>
      </div>
      {error && !error.field && <Alert>{error.msg}</Alert>}
      <Field label="Nome" name="name" autoComplete="name" value={form.name} onChange={set('name')} error={fe('name')} autoFocus />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        placeholder={domains[0] ? `nome@${domains[0]}` : 'nome@empresa.pt'}
        value={form.email}
        onChange={set('email')}
        error={fe('email')}
      />
      <Field
        label="Palavra-passe"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="Mínimo 10 caracteres, com letras e números."
        value={form.password}
        onChange={set('password')}
        error={fe('password')}
      />
      <Field label="Confirmar palavra-passe" name="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={fe('confirm')} />
      <PrimaryButton type="submit" loading={loading} className="mt-2 w-full">
        Criar conta e entrar
        {!loading && <ArrowIcon className="h-4 w-4" />}
      </PrimaryButton>
    </motion.form>
  )
}
