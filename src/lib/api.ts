/**
 * Cliente da API. Os pedidos levam o cookie de sessão (httpOnly) automaticamente.
 */

export class ApiError extends Error {
  status: number
  field?: string
  constructor(status: number, message: string, field?: string) {
    super(message)
    this.status = status
    this.field = field
  }
}

/** Chamado quando a sessão expira a meio da utilização (ver main/App). */
let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const { method = 'GET', body } = options

  // Pré-visualização sem servidor (só em builds com VITE_PREVIEW=1; eliminado do build normal)
  if (import.meta.env.VITE_PREVIEW) {
    const { mockApi } = await import('../preview/mockServer')
    try {
      return (await mockApi(path, method, body)) as T
    } catch (e) {
      if (e instanceof ApiError && e.status === 401 && !path.startsWith('/auth/')) onUnauthorized?.()
      throw e
    }
  }

  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Sem ligação ao servidor. Verifica a tua ligação à internet.')
  }
  const data = res.headers.get('content-type')?.includes('application/json') ? await res.json() : null
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/me')) onUnauthorized?.()
    throw new ApiError(res.status, data?.error ?? 'Ocorreu um erro inesperado.', data?.field)
  }
  return data as T
}
