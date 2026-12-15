import { useEffect } from 'react'

/** Janela de diálogo padrão das telas de gestão. Esc fecha. */
export function Janela({ titulo, aoFechar, children, largura = 'max-w-lg' }: { titulo: string; aoFechar: () => void; children: React.ReactNode; largura?: string }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [aoFechar])
  return (
    <div role="dialog" aria-modal="true" aria-label={titulo} className="fixed inset-0 z-10 flex items-start justify-center overflow-auto bg-tinta/45 p-6">
      <div className={`mt-8 w-full ${largura} rounded-xl bg-white p-6 shadow-janela`}>
        <div className="mb-4 flex items-center"><h2 className="text-xl font-bold">{titulo}</h2><button type="button" onClick={aoFechar} aria-label="Fechar" className="ml-auto h-9 w-9 rounded-lg text-xl hover:bg-fundo">×</button></div>
        {children}
      </div>
    </div>
  )
}
