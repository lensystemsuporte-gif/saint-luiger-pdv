import { useState } from 'react'
import { aplicarTema, temaAtual } from '../tema'

/** Alterna claro/escuro. `compacto` mostra só o ícone. */
export function BotaoTema({ compacto = false, className = '' }: { compacto?: boolean; className?: string }) {
  const [t, setT] = useState(temaAtual())
  const escuro = t === 'escuro'
  const alternar = () => { const n = escuro ? 'claro' : 'escuro'; aplicarTema(n); setT(n) }
  return (
    <button type="button" onClick={alternar} aria-label={escuro ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'} title={escuro ? 'Tema claro' : 'Tema escuro'} className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-semibold ${className}`}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {escuro ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M19 5l-1.500 1.500M6.500 17.500L5 19" /></> : <path d="M20 14.500A8 8 0 019.500 4 8 8 0 1020 14.500z" />}
      </svg>
      {!compacto && (escuro ? 'Tema claro' : 'Tema escuro')}
    </button>
  )
}
