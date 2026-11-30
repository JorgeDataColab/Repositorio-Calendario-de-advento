/** Faixa e aviso mostrados apenas na pré-visualização (VITE_PREVIEW=1). */
export function PreviewBar() {
  return (
    <div className="relative z-40 bg-gold px-4 py-2 text-center text-[12px] font-semibold leading-snug text-pine-deep">
      Pré-visualização com dados de exemplo · simula o dia 9 de dezembro · sem servidor (as alterações perdem-se ao recarregar)
    </div>
  )
}

export function previewNotice(): string | null {
  if (!import.meta.env.VITE_PREVIEW) return null
  return 'Pré-visualização: administrador ana@datacolab.pt · colaborador rui@datacolab.pt (ou qualquer pessoa da lista de exemplo, nome@datacolab.pt) · palavra-passe Natal2026'
}
