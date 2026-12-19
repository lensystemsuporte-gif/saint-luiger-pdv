interface Props {
  desabilitado?: boolean
  aoDigitar: (d: string) => void
  aoApagar: () => void
  aoConfirmar: () => void
}

/** Teclado de toque para a tela do caixa. O teclado físico também funciona (tratado na tela de login). */
export function TecladoPin({ desabilitado, aoDigitar, aoApagar, aoConfirmar }: Props) {
  const base = 'h-[max(2.2rem,5.6cqh)] rounded-xl border border-linha bg-papel text-2xl font-semibold text-tinta shadow-sm active:bg-fundo'
  return (
    <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="Teclado numérico">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
        <button key={n} type="button" className={base} disabled={desabilitado} onClick={() => aoDigitar(n)}>{n}</button>
      ))}
      <button type="button" className={`${base} text-sm`} disabled={desabilitado} onClick={aoApagar}>Apagar</button>
      <button type="button" className={base} disabled={desabilitado} onClick={() => aoDigitar('0')}>0</button>
      <button type="button" className="h-[max(2.2rem,5.6cqh)] rounded-xl bg-vermelho text-base font-bold text-white shadow-sm active:bg-vermelho-esc" disabled={desabilitado} onClick={aoConfirmar}>Entrar</button>
    </div>
  )
}
