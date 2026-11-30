import { AnimatePresence, motion } from 'framer-motion'
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { EyeIcon } from './Icons'

/** Componentes de formulário partilhados (login, configuração inicial e administração). */

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string | null
  tone?: 'light' | 'card'
}

export function Field({ label, hint, error, className = '', type = 'text', ...rest }: FieldProps) {
  const id = useId()
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-pine-deep">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && show ? 'text' : type}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
          className={`h-12 w-full rounded-xl border bg-white px-4 text-[15px] text-pine-deep outline-none transition placeholder:text-pine-deep/35 focus:border-pine focus:ring-4 focus:ring-pine/15 ${
            error ? 'border-red-400/80' : 'border-pine-deep/15'
          } ${isPassword ? 'pr-12' : ''}`}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
            className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-pine-deep/50 transition hover:bg-pine-mist hover:text-pine-deep"
          >
            <EyeIcon off={show} className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {error ? (
          <motion.p
            key="e"
            id={`${id}-err`}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-1.5 text-[13px] text-red-700"
          >
            {error}
          </motion.p>
        ) : hint ? (
          <p id={`${id}-hint`} className="mt-1.5 text-[12px] text-pine-deep/50">
            {hint}
          </p>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

export function Alert({ tone = 'error', children }: { tone?: 'error' | 'success' | 'info'; children: ReactNode }) {
  const styles = {
    error: 'border-red-300/70 bg-red-50 text-red-900',
    success: 'border-pine/30 bg-pine-mist text-pine-deep',
    info: 'border-gold/50 bg-gold/10 text-pine-deep',
  }[tone]
  return (
    <motion.div
      role={tone === 'error' ? 'alert' : 'status'}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed ${styles}`}
    >
      <span
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${tone === 'error' ? 'bg-red-500' : tone === 'success' ? 'bg-pine' : 'bg-gold'}`}
      />
      <div>{children}</div>
    </motion.div>
  )
}

export function PrimaryButton({
  children,
  loading,
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={loading || rest.disabled}
      className={`relative inline-flex h-12 items-center justify-center gap-2 rounded-full bg-pine-deep px-6 text-[15px] font-semibold text-cream transition hover:bg-pine disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-cream/30 border-t-cream" />}
      {children}
    </button>
  )
}
