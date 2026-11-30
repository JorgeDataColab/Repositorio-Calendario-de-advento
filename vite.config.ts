import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Em desenvolvimento, /api é encaminhado para o servidor Node (npm run dev:server).
export default defineConfig(({ mode }) => ({
  base: '/',
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3000' } },
  // A pré-visualização fica num único ficheiro JS (sem carregamentos dinâmicos)
  build: mode === 'preview' ? { rollupOptions: { output: { inlineDynamicImports: true } } } : undefined,
}))
