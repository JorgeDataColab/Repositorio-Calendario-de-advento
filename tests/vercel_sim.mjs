/**
 * Simula localmente o Vercel a partir de .vercel/output:
 * aplica as rotas do config.json, serve os estáticos e chama a função da API
 * com o URL reescrito pelas rotas (pior caso), tal como no Vercel.
 * Uso: VERCEL=1 DATABASE_URL=... node tests/vercel_sim.mjs [porta]
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '.vercel', 'output')
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'))
const require = createRequire(import.meta.url)
const fn = require(path.join(root, 'functions', 'api.func', 'index.cjs'))
const port = Number(process.argv[2] ?? 3900)
const types = { '.jpg': 'image/jpeg', '.png': 'image/png', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' }

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    let p = url.pathname
    const headers = {}
    for (const r of config.routes) {
      if (r.handle === 'filesystem') {
        const file = path.join(root, 'static', p)
        if (p !== '/' && fs.existsSync(file) && fs.statSync(file).isFile()) {
          res.writeHead(200, { ...headers, 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' })
          return fs.createReadStream(file).pipe(res)
        }
        continue
      }
      const m = p.match(new RegExp(r.src))
      if (!m) continue
      Object.assign(headers, r.headers ?? {})
      if (r.continue) continue
      if (r.dest) {
        const dest = r.dest.replace(/\$(\d)/g, (_, i) => m[Number(i)] ?? '')
        if (dest.startsWith('/api')) {
          // a função recebe o URL reescrito (+ query original)
          const [dp, dq] = dest.split('?')
          const q = new URLSearchParams(dq)
          url.searchParams.forEach((v, k) => q.append(k, v))
          req.url = dp + (q.toString() ? `?${q}` : '')
          for (const [k, v] of Object.entries(headers)) res.setHeader(k, v)
          return fn(req, res)
        }
        p = dest
        const file = path.join(root, 'static', p)
        res.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8' })
        return fs.createReadStream(file).pipe(res)
      }
    }
    res.writeHead(404).end()
  })
  .listen(port, () => console.log(`simulação Vercel em http://localhost:${port}`))
