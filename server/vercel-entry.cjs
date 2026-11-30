/**
 * Entrada da função do Vercel: a aplicação Express como handler (req, res).
 * Empacotada por scripts/build-vercel.mjs em .vercel/output/functions/api.func.
 *
 * As rotas do Vercel enviam /api/<caminho> para esta função com ?__p=<caminho>.
 * Se o Vercel entregar o URL já reescrito (/api?__p=…), reconstrói-se o caminho
 * original; se entregar o URL original, apenas se remove o __p.
 */
const { createApp } = require('./app.ts')

const app = createApp()

module.exports = function handler(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost')
    const p = url.searchParams.get('__p')
    url.searchParams.delete('__p')
    const query = url.searchParams.toString()
    let pathname = url.pathname
    if (p !== null && !pathname.startsWith('/api/')) pathname = `/api/${p}`
    req.url = pathname + (query ? `?${query}` : '')
  } catch {
    /* URL inesperado: segue como veio */
  }
  return app(req, res)
}
