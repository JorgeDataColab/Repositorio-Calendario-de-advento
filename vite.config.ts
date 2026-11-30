import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Endereço público do site, usado nas etiquetas de pré-visualização do link
 * (as aplicações exigem URLs absolutos para a imagem). No Vercel usa o domínio
 * de produção do projeto; pode ser forçado com SITE_URL.
 */
const SITE_URL = (
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
  'https://repositorio-calendario-de-advento.vercel.app'
).replace(/\/$/, '')

const siteUrl = (): Plugin => ({
  name: 'site-url',
  transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', SITE_URL),
})

// Em desenvolvimento, /api é encaminhado para o servidor Node (npm run dev:server).
export default defineConfig(({ mode }) => ({
  base: '/',
  plugins: [react(), siteUrl()],
  server: { proxy: { '/api': 'http://localhost:3000' } },
  // A pré-visualização fica num único ficheiro JS (sem carregamentos dinâmicos)
  build: mode === 'preview' ? { rollupOptions: { output: { inlineDynamicImports: true } } } : undefined,
}))
