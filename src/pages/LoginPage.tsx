import { AnimatePresence, motion, useAnimationControls } from 'framer-motion'
import { useState, type FormEvent } from 'react'
import { Alert, Field, PrimaryButton } from '../components/Form'
import { ArrowIcon } from '../components/Icons'
import { api, ApiError } from '../lib/api'
import type { Me } from '../../shared/types'
import { AuthLayout } from './AuthLayout'
import { RegisterForm } from './RegisterForm'

/** Ecrã de entrada: iniciar sessão, criar conta (colaboradores) ou pedir recuperação da palavra-passe. */
/** Contas de exemplo da pré-visualização (sem servidor). */
const PREVIEW_LOGINS = [
  { label: 'Administrador', identifier: 'ana@datacolab.pt', password: 'Natal2026' },
  { label: 'Colaborador', identifier: 'rui@datacolab.pt', password: 'Natal2026' },
]

export function LoginPage({
  onLoggedIn,
  notice,
  signupEnabled = false,
  domains = [],
}: {
  onLoggedIn: (me: Me) => void
  notice?: string | null
  signupEnabled?: boolean
  domains?: string[]
}) {
  const [mode, setMode] = useState<'login' | 'forgot' | 'register'>('login')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<{ msg: string; field?: string } | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const shake = useAnimationControls()

  async function submitLogin(e?: FormEvent, creds?: { identifier: string; password: string }) {
    e?.preventDefault()
    setError(null)
    const identifier_ = creds?.identifier ?? identifier
    const password_ = creds?.password ?? password
    if (creds) {
      setIdentifier(creds.identifier)
      setPassword(creds.password)
    }
    if (!identifier_.trim()) return setError({ msg: 'Indica o teu email ou nome de utilizador.', field: 'identifier' })
    if (!password_) return setError({ msg: 'Indica a tua palavra-passe.', field: 'password' })
    setLoading(true)
    try {
      const { user } = await api<{ user: Me }>('/auth/login', { method: 'POST', body: { identifier: identifier_, password: password_ } })
      onLoggedIn(user)
    } catch (err) {
      const ae = err as ApiError
      setError({ msg: ae.message })
      setPassword('')
      shake.start({ x: [0, -8, 8, -5, 5, 0], transition: { duration: 0.4 } })
    } finally {
      setLoading(false)
    }
  }

  async function submitForgot(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!identifier.trim()) return setError({ msg: 'Indica o teu email ou nome de utilizador.', field: 'identifier' })
    setLoading(true)
    try {
      const r = await api<{ message: string }>('/auth/forgot', { method: 'POST', body: { identifier } })
      setSent(r.message)
    } catch (err) {
      setError({ msg: (err as Error).message })
    } finally {
      setLoading(false)
    }
  }

  const switchMode = (m: 'login' | 'forgot' | 'register') => {
    setMode(m)
    setError(null)
    setSent(null)
  }

  return (
    <AuthLayout>
      <motion.div animate={shake}>
        <AnimatePresence mode="wait">
          {mode === 'register' ? (
            <RegisterForm key="register" domains={domains} onDone={onLoggedIn} onBack={() => switchMode('login')} />
          ) : mode === 'login' ? (
            <motion.form
              key="login"
              onSubmit={submitLogin}
              noValidate
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
              data-testid="login-form"
            >
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-pine">Área reservada</p>
                <h2 className="mt-2 font-display text-[2.2rem] leading-none sm:text-[2.6rem]">Bem-vindo de volta</h2>
                <p className="mt-3 text-[15px] leading-relaxed text-pine-deep/65">
                  Inicia sessão com o teu email{domains[0] ? ` @${domains[0]}` : ''} para abrires as surpresas de hoje.
                </p>
              </div>

              {notice && !error && <Alert tone="info">{notice}</Alert>}
              {error && !error.field && <Alert>{error.msg}</Alert>}

              <Field
                label="Email ou nome de utilizador"
                name="identifier"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="nome@datacolab.pt"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                error={error?.field === 'identifier' ? error.msg : null}
                autoFocus
              />
              <Field
                label="Palavra-passe"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={error?.field === 'password' ? error.msg : null}
              />

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-sm font-semibold text-pine underline-offset-4 hover:underline"
                >
                  Esqueceste-te da palavra-passe?
                </button>
              </div>

              <PrimaryButton type="submit" loading={loading} className="w-full">
                Entrar no calendário
                {!loading && <ArrowIcon className="h-4 w-4" />}
              </PrimaryButton>

              {signupEnabled && (
                <p className="text-center text-sm text-pine-deep/65">
                  Ainda não tens conta?{' '}
                  <button type="button" onClick={() => switchMode('register')} data-testid="go-register" className="font-semibold text-pine underline-offset-4 hover:underline">
                    Criar conta
                  </button>
                </p>
              )}

              {import.meta.env.VITE_PREVIEW && (
                <div className="rounded-2xl border border-dashed border-gold bg-gold/10 p-4" data-testid="quick-login">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-ink">Pré-visualização · entrar com um clique</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {PREVIEW_LOGINS.map((c) => (
                      <button
                        key={c.identifier}
                        type="button"
                        onClick={() => submitLogin(undefined, c)}
                        className="rounded-xl bg-white px-3 py-2.5 text-left text-sm transition hover:bg-pine-mist"
                      >
                        <span className="block font-semibold">{c.label}</span>
                        <span className="block truncate text-xs text-pine-deep/55">{c.identifier}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.form>
          ) : (
            <motion.form
              key="forgot"
              onSubmit={submitForgot}
              noValidate
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-2 text-sm font-semibold text-pine-deep/60 hover:text-pine-deep"
              >
                <ArrowIcon dir="left" className="h-4 w-4" /> Voltar
              </button>
              <div>
                <h2 className="font-display text-[2.2rem] leading-none sm:text-[2.6rem]">Recuperar acesso</h2>
                <p className="mt-3 text-[15px] leading-relaxed text-pine-deep/65">
                  Indica o teu email ou nome de utilizador. O pedido segue para o administrador, que te enviará uma nova
                  palavra-passe.
                </p>
              </div>

              {sent ? (
                <Alert tone="success">{sent}</Alert>
              ) : (
                <>
                  {error && !error.field && <Alert>{error.msg}</Alert>}
                  <Field
                    label="Email ou nome de utilizador"
                    name="identifier"
                    autoComplete="username"
                    autoCapitalize="none"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    error={error?.field === 'identifier' ? error.msg : null}
                    autoFocus
                  />
                  <PrimaryButton type="submit" loading={loading} className="w-full">
                    Enviar pedido
                  </PrimaryButton>
                </>
              )}
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>

      <p className="mt-10 text-center text-xs text-pine-deep/45">
        Acesso individual e intransmissível. As entradas no calendário ficam registadas.
      </p>
    </AuthLayout>
  )
}
