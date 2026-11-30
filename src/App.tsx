import { useCallback, useEffect, useState } from 'react'
import { api, ApiError, setUnauthorizedHandler } from './lib/api'
import type { Me } from '../shared/types'
import { CalendarPage } from './pages/CalendarPage'
import { LoginPage } from './pages/LoginPage'
import { SetupPage } from './pages/SetupPage'
import { AdminPage } from './pages/admin/AdminPage'
import { PreviewBar, previewNotice } from './preview/PreviewBar'

/**
 * Raiz da aplicação: decide o ecrã a mostrar.
 *  configuração inicial → login → calendário (ou #admin para administradores).
 * A proteção real é feita no servidor: sem sessão válida a API não devolve nada.
 */
type Status = 'loading' | 'setup' | 'login' | 'ready' | 'offline'

const isAdminHash = () => window.location.hash === '#admin'

export default function App() {
  return (
    <>
      {import.meta.env.VITE_PREVIEW && <PreviewBar />}
      <Screens />
    </>
  )
}

function Screens() {
  const [status, setStatus] = useState<Status>('loading')
  const [me, setMe] = useState<Me | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [adminView, setAdminView] = useState(isAdminHash)
  const [offlineReason, setOfflineReason] = useState<string | null>(null)
  const [signup, setSignup] = useState<{ enabled: boolean; domains: string[] }>({ enabled: false, domains: [] })

  const boot = useCallback(async () => {
    try {
      const st = await api<{ needsSetup: boolean; signupEnabled?: boolean; allowedEmailDomains?: string[] }>('/setup/status')
      setSignup({ enabled: Boolean(st.signupEnabled), domains: st.allowedEmailDomains ?? [] })
      if (st.needsSetup) return setStatus('setup')
      try {
        const { user } = await api<{ user: Me }>('/auth/me')
        setMe(user)
        setStatus('ready')
      } catch {
        setStatus('login')
      }
    } catch (e) {
      // 503 = o servidor respondeu mas a base de dados não está disponível/configurada;
      // 404 = a API não está publicada (ex.: só o site estático foi publicado).
      const err = e as ApiError
      setOfflineReason(
        err.status === 503
          ? err.message
          : err.status === 404
            ? 'O servidor da API não foi encontrado. Confirma que o projeto foi publicado com o build do Vercel (vercel.json).'
            : err.status === 0
              ? 'Sem ligação à internet ou ao servidor.'
              : err.message,
      )
      setStatus('offline')
    }
  }, [])

  useEffect(() => {
    boot()
    setUnauthorizedHandler(() => {
      setMe(null)
      setNotice('A tua sessão terminou. Inicia sessão novamente.')
      setStatus('login')
    })
    const onHash = () => setAdminView(isAdminHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [boot])

  const loggedIn = (user: Me) => {
    setMe(user)
    setNotice(null)
    setStatus('ready')
  }

  const logout = async () => {
    try {
      await api('/auth/logout', { method: 'POST', body: {} })
    } finally {
      setMe(null)
      setNotice(null)
      setStatus('login')
      history.replaceState(null, '', window.location.pathname)
      setAdminView(false)
    }
  }

  const go = (admin: boolean) => {
    if (admin) window.location.hash = 'admin'
    else history.replaceState(null, '', window.location.pathname)
    setAdminView(admin)
    window.scrollTo(0, 0)
  }

  if (status === 'loading')
    return (
      <div className="grid min-h-screen place-items-center bg-cream">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-pine/20 border-t-pine" aria-label="A carregar" />
      </div>
    )
  if (status === 'offline')
    return (
      <div className="grid min-h-screen place-items-center bg-cream p-6 text-center font-sans text-pine-deep">
        <div>
          <p className="font-display text-3xl">Não foi possível abrir o calendário</p>
          {offlineReason && (
            <p className="mx-auto mt-3 max-w-md text-sm text-pine-deep/70" data-testid="offline-reason">
              {offlineReason}
            </p>
          )}
          <button type="button" onClick={boot} className="mt-4 h-11 rounded-full bg-pine-deep px-5 text-sm font-semibold text-cream">
            Tentar de novo
          </button>
        </div>
      </div>
    )
  if (status === 'setup') return <SetupPage onDone={loggedIn} />
  if (status === 'login' || !me)
    return <LoginPage onLoggedIn={loggedIn} notice={notice ?? previewNotice()} signupEnabled={signup.enabled} domains={signup.domains} />
  if (adminView && me.role === 'admin') return <AdminPage me={me} onBack={() => go(false)} onLogout={logout} />
  return <CalendarPage key={me.id} me={me} onLogout={logout} onAdmin={() => go(true)} />
}
