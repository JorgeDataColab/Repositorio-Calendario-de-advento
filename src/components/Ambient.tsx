import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef } from 'react'

/**
 * Neve animada desenhada num canvas.
 * - tone «soft» (por omissão): pontos turquesa e dourados muito subtis, fixos
 *   atrás do conteúdo do calendário;
 * - tone «light»: flocos brancos mais visíveis, com profundidade (tamanhos,
 *   velocidades e transparências diferentes), para fundos escuros como o
 *   painel do login. Ocupa o elemento pai (position: absolute).
 * Desliga-se com «prefers-reduced-motion».
 */
export function Snowfall({ tone = 'soft' }: { tone?: 'soft' | 'light' }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const reduce = useReducedMotion()

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || reduce) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const light = tone === 'light'
    let w = 0
    let h = 0
    let raf = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    type Flake = { x: number; y: number; r: number; s: number; d: number; a: number; gold: boolean }
    let flakes: Flake[] = []
    const make = (anywhere: boolean): Flake => {
      const depth = Math.random() // 0 = longe, 1 = perto
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -6,
        r: light ? 0.7 + depth * 2.6 : Math.random() * 1.6 + 0.6,
        s: light ? 0.25 + depth * 0.9 : Math.random() * 0.35 + 0.15,
        d: Math.random() * Math.PI * 2,
        a: light ? 0.25 + depth * 0.6 : 1,
        gold: Math.random() < (light ? 0.12 : 0.25),
      }
    }

    const resize = () => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const target = light ? Math.round(Math.min(160, (w * h) / 7000)) : Math.round(Math.min(70, (w * h) / 22000))
      flakes = Array.from({ length: target }, () => make(true))
    }
    resize()
    window.addEventListener('resize', resize)

    const tick = () => {
      ctx.clearRect(0, 0, w, h)
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i]
        f.y += f.s
        f.d += 0.012
        f.x += Math.sin(f.d) * (light ? 0.35 : 0.25)
        if (f.y > h + 6) flakes[i] = make(false)
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx.fillStyle = light
          ? f.gold
            ? `rgba(229,200,125,${f.a})`
            : `rgba(255,255,255,${f.a})`
          : f.gold
            ? 'rgba(229,200,125,0.7)'
            : 'rgba(50,174,153,0.28)'
        ctx.fill()
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [reduce, tone])

  return (
    <canvas
      ref={ref}
      data-testid={`snow-${tone}`}
      className={`pointer-events-none h-full w-full ${tone === 'light' ? 'absolute inset-0' : 'fixed inset-0 -z-0'}`}
      aria-hidden
    />
  )
}

/** Notificação breve no fundo do ecrã. */
export function Toast({ message }: { message: string | null }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex justify-center px-4" aria-live="polite">
      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            className="rounded-full bg-pine-deep px-5 py-3 text-sm font-medium text-cream shadow-soft"
          >
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Diálogo de confirmação próprio (os diálogos nativos do browser são evitados). */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  body: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onCancel])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-pine-deep/60 backdrop-blur-sm" onClick={onCancel} />
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            initial={{ y: 20, scale: 0.96 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 10, scale: 0.98 }}
            className="relative w-full max-w-sm rounded-3xl bg-cream p-6 shadow-soft"
          >
            <h3 id="confirm-title" className="font-display text-2xl text-pine-deep">
              {title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-pine-deep/70">{body}</p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="h-10 rounded-full px-4 text-sm font-semibold text-pine-deep hover:bg-pine-mist"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={onConfirm}
                autoFocus
                className="h-10 rounded-full bg-pine-deep px-5 text-sm font-semibold text-cream hover:bg-pine"
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
