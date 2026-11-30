import type { Category } from '../../shared/types'

/**
 * Iconografia em traço fino, desenhada à medida.
 * Elementos natalícios reinterpretados de forma minimalista.
 */

type P = { className?: string; strokeWidth?: number }
const base = (sw = 1.5) => ({
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: sw,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
})

export const CupIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M4 10h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-4Z" />
    <path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16" />
    <path d="M8 3c-.8 1 .8 2 0 3M12 3c-.8 1 .8 2 0 3" />
  </svg>
)

export const LeafIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15" />
    <path d="M5 19 13 11" />
  </svg>
)

export const SparkIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
    <path d="M12 8.5 13.2 10.8 15.5 12 13.2 13.2 12 15.5 10.8 13.2 8.5 12 10.8 10.8Z" />
  </svg>
)

export const TargetIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="12" cy="12" r=".6" fill="currentColor" />
  </svg>
)

export const SnowIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
    <path d="m10 4.5 2 2 2-2M10 19.5l2-2 2 2" />
  </svg>
)

export const StarIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9Z" />
  </svg>
)

export const GiftIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <rect x="4" y="9" width="16" height="11" rx="1.5" />
    <path d="M3 9h18M12 9v11" />
    <path d="M12 9c-1.5-3-5-4-5-1.5S10 9 12 9c2 0 5-.5 5-1.5S13.5 6 12 9Z" />
  </svg>
)

export const LockIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
)

export const ShareIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M12 15V4M8 8l4-4 4 4" />
    <path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
  </svg>
)

export const ResetIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M4 12a8 8 0 1 0 2.4-5.7" />
    <path d="M4 4v4h4" />
  </svg>
)

export const CloseIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
)

export const ArrowIcon = ({ className, strokeWidth, dir = 'right' }: P & { dir?: 'left' | 'right' }) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)} style={{ transform: dir === 'left' ? 'scaleX(-1)' : undefined }}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
)

export const BellIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
    <path d="M12 3v2" />
  </svg>
)

export const TreeIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M12 3 7 10h3l-4 6h12l-4-6h3Z" />
    <path d="M12 16v5" />
  </svg>
)

export const PeopleIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <circle cx="8" cy="8" r="2.6" />
    <circle cx="16" cy="8" r="2.6" />
    <path d="M3.5 18.5a4.5 4.5 0 0 1 9 0M11.5 18.5a4.5 4.5 0 0 1 9 0" />
  </svg>
)

export const CATEGORY_ICON: Record<Category, (p: P) => React.ReactElement> = {
  humor: CupIcon,
  pausa: LeafIcon,
  criatividade: SparkIcon,
  desafio: TargetIcon,
  curiosidade: SnowIcon,
  desejo: StarIcon,
  recompensa: GiftIcon,
  boasvindas: BellIcon,
  natal: TreeIcon,
  encontro: PeopleIcon,
}

/**
 * Ornamentos subtis desenhados no painel de cada porta fechada.
 * Rodam entre cinco motivos para que a grelha não seja repetitiva.
 */
export function Ornament({ variant, className }: { variant: number; className?: string }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1, strokeLinecap: 'round' as const }
  switch (variant % 5) {
    case 0: // bola pendurada
      return (
        <svg viewBox="0 0 40 60" className={className} {...p}>
          <path d="M20 0v22" />
          <rect x="17" y="22" width="6" height="4" rx="1" />
          <circle cx="20" cy="38" r="12" />
          <path d="M8.5 35c7 3 16 3 23 0" />
        </svg>
      )
    case 1: // árvore geométrica
      return (
        <svg viewBox="0 0 40 60" className={className} {...p}>
          <path d="M20 6 8 30h24Z" />
          <path d="M20 18 4 48h32Z" />
          <path d="M20 48v8" />
        </svg>
      )
    case 2: // estrela de linhas
      return (
        <svg viewBox="0 0 40 40" className={className} {...p}>
          <path d="M20 2v36M2 20h36M7 7l26 26M33 7 7 33" />
          <circle cx="20" cy="20" r="3" />
        </svg>
      )
    case 3: // laço
      return (
        <svg viewBox="0 0 40 40" className={className} {...p}>
          <path d="M20 20c-6-8-15-8-15-2s9 6 15 2Z" />
          <path d="M20 20c6-8 15-8 15-2s-9 6-15 2Z" />
          <path d="M20 20 13 34M20 20l7 14" />
        </svg>
      )
    default: // arco de azevinho minimalista
      return (
        <svg viewBox="0 0 40 40" className={className} {...p}>
          <circle cx="20" cy="20" r="14" />
          <circle cx="20" cy="6" r="2" />
          <circle cx="16" cy="7" r="1.4" />
        </svg>
      )
  }
}

export const LogoutIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
    <path d="M10 16l-4-4 4-4M6 12h10" />
  </svg>
)

export const ChartIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M4 20h16" />
    <path d="M7 16v-5M12 16V7M17 16v-8" />
  </svg>
)

export const UsersIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
    <path d="M15.5 5.3a3.2 3.2 0 0 1 0 5.4M17.5 19a5.5 5.5 0 0 0-2.4-4.5" />
  </svg>
)

export const SearchIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </svg>
)

export const EyeIcon = ({ className, strokeWidth, off }: P & { off?: boolean }) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.8" />
    {off && <path d="M4 4l16 16" />}
  </svg>
)

export const KeyIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <circle cx="8" cy="15" r="4" />
    <path d="m11 12 8-8M16 7l2 2M14 9l2 2" />
  </svg>
)

export const PlusIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const DownloadIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M12 4v11M8 11l4 4 4-4" />
    <path d="M5 19h14" />
  </svg>
)

export const TrophyIcon = ({ className, strokeWidth }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base(strokeWidth)}>
    <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
    <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4" />
    <path d="M12 13v4M8.5 20h7M10 17h4v3h-4z" />
  </svg>
)
