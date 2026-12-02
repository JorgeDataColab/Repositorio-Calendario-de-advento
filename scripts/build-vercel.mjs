/**
 * Build para o Vercel (Build Output API v3).
 *
 * Gera .vercel/output com:
 *  - static/                 → o calendário (resultado do `vite build`), servido pela CDN
 *  - functions/api.func/     → a API (Express) empacotada numa função Node.js
 *  - config.json             → rotas: /api/* para a função, o resto para a SPA,
 *                              com cabeçalhos de segurança e cache dos assets
 *
 * Corre automaticamente no Vercel (npm run build com VERCEL=1, ou buildCommand do vercel.json).
 */
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const out = path.join(root, '.vercel', 'output')
const dist = path.join(root, 'dist')

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('Falta dist/: corre primeiro o build do frontend (vite build).')
  process.exit(1)
}

fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out, { recursive: true })

// 1) Ficheiros estáticos
fs.cpSync(dist, path.join(out, 'static'), { recursive: true })

// 2) Função da API
const fnDir = path.join(out, 'functions', 'api.func')
fs.mkdirSync(fnDir, { recursive: true })
await build({
  entryPoints: [path.join(root, 'server', 'vercel-entry.cjs')],
  outfile: path.join(fnDir, 'index.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  // PGlite só é usado em desenvolvimento; pg-native é opcional no driver pg
  external: ['@electric-sql/pglite', 'pg-native'],
  logLevel: 'warning',
})
fs.writeFileSync(
  path.join(fnDir, '.vc-config.json'),
  JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.cjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 30 }, null, 2),
)

// 3) Rotas e cabeçalhos
const security = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
}
const config = {
  version: 3,
  routes: [
    // API → função (o caminho original segue também em __p)
    { src: '^/api/(.*)$', dest: '/api?__p=$1' },
    { src: '^/api$', dest: '/api' },
    // Cabeçalhos de segurança para tudo o resto
    { src: '^/(.*)$', headers: security, continue: true },
    // noindex em tudo, menos na página inicial, na imagem de pré-visualização e no robots.txt:
    // os leitores de pré-visualização (Teams, Outlook, LinkedIn…) ignoram páginas marcadas assim.
    { src: '^/(?!$|index\\.html$|og-image\\.jpg$|preview-calendario-2026\\.jpg$|robots\\.txt$).*$', headers: { 'X-Robots-Tag': 'noindex, nofollow' }, continue: true },
    {
      src: '^/(og-image|preview-calendario-2026)\\.jpg$',
      headers: { 'Cache-Control': 'public, max-age=86400', 'Cross-Origin-Resource-Policy': 'cross-origin', 'Access-Control-Allow-Origin': '*' },
      continue: true,
    },
    { src: '^/assets/(.*)$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
    { handle: 'filesystem' },
    // SPA: qualquer outro caminho devolve o index.html
    { src: '^/(.*)$', dest: '/index.html', headers: { 'Cache-Control': 'no-cache' } },
  ],
}
fs.writeFileSync(path.join(out, 'config.json'), JSON.stringify(config, null, 2))

const size = (fs.statSync(path.join(fnDir, 'index.cjs')).size / 1024).toFixed(0)
console.log(`✓ .vercel/output pronto (função da API: ${size} KB)`)
