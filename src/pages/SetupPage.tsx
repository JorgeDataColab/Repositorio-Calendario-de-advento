import { useState, type FormEvent } from 'react'
import { Alert, Field, PrimaryButton } from '../components/Form'
import { api, ApiError } from '../lib/api'
import type { Me } from '../../shared/types'
import { AuthLayout } from './AuthLayout'

/**
 * Configuração inicial: cria o primeiro administrador.
 * Exige o código de uso único que o servidor escreve no seu registo
 * (ou o definido em SETUP_TOKEN). Só aparece enquanto não houver administrador.
 */
export function SetupPage({ onDone }: { onDone: (me: Me) => void }) {
  const [form, setForm] = useState({ token: '', name: '', email: '', username: '', password: '', confirm: '' })
  const [error, setError] = useState<{ msg: string; field?: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const fe = (k: string) => (error?.field === k ? error.msg : null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (form.password !== form.confirm) return setError({ msg: 'As palavras-passe não coincidem.', field: 'confirm' })
    setLoading(true)
    try {
      const { confirm: _c, ...body } = form
      const { user } = await api<{ user: Me }>('/setup', { method: 'POST', body })
      onDone(user)
    } catch (err) {
      const ae = err as ApiError
      setError({ msg: ae.message, field: ae.field })
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout>
      <form onSubmit={submit} noValidate className="space-y-4" data-testid="setup-form">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-pine">Configuração inicial</p>
          <h2 className="mt-2 font-display text-[2.1rem] leading-none sm:text-[2.4rem]">Criar administrador</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-pine-deep/65">
            Este passo só acontece uma vez. Usa o código de configuração que aparece no registo do servidor.
          </p>
        </div>
        {error && !error.field && <Alert>{error.msg}</Alert>}
        <Field label="Código de configuração" value={form.token} onChange={set('token')} error={fe('token')} autoComplete="off" spellCheck={false} />
        <Field label="Nome" value={form.name} onChange={set('name')} error={fe('name')} autoComplete="name" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" type="email" value={form.email} onChange={set('email')} error={fe('email')} autoComplete="email" />
          <Field label="Nome de utilizador" hint="Opcional" value={form.username} onChange={set('username')} error={fe('username')} autoCapitalize="none" />
        </div>
        <Field
          label="Palavra-passe"
          type="password"
          value={form.password}
          onChange={set('password')}
          error={fe('password')}
          hint="Mínimo 10 caracteres, com letras e números."
          autoComplete="new-password"
        />
        <Field label="Confirmar palavra-passe" type="password" value={form.confirm} onChange={set('confirm')} error={fe('confirm')} autoComplete="new-password" />
        <PrimaryButton type="submit" loading={loading} className="mt-2 w-full">
          Criar conta de administrador
        </PrimaryButton>
      </form>
    </AuthLayout>
  )
}
