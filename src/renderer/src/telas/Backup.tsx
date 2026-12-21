import { useCallback, useEffect, useState } from 'react'
import type { InfoBackup, PainelBackup, SessaoInfo } from '../../../shared/ipc'
import { Janela } from '../componentes/Janela'
import { mensagemDe } from '../util'

const ROTULO: Record<InfoBackup['tipo'], string> = { auto: 'Automático (diário)', fechamento: 'Ao fechar o caixa', manual: 'Manual', seguranca: 'Segurança (antes de restaurar ou atualizar)' }

export const tamanho = (b: number): string => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`)
const dataHora = (iso: string): string => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

/** Horas desde o último backup; null se nunca houve. */
export function horasDesde(iso: string | null, agora = Date.now()): number | null {
  return iso ? (agora - new Date(iso).getTime()) / 3_600_000 : null
}

export function Backup({ sessao }: { sessao: SessaoInfo }) {
  const token = sessao.token
  const [painel, setPainel] = useState<PainelBackup | null>(null)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [restaurando, setRestaurando] = useState<InfoBackup | null>(null)

  const recarregar = useCallback(async () => setPainel(await window.api.invoke('backup:listar', token)), [token])
  useEffect(() => { void recarregar() }, [recarregar])
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 5000); return () => clearTimeout(t) }, [aviso])

  const agora = async () => {
    setOcupado(true); setErro('')
    try {
      const r = await window.api.invoke('backup:agora', token)
      setAviso(r.extraErro ?? 'Backup feito e conferido.')
      await recarregar()
    } catch (e) { setErro(mensagemDe(e)) } finally { setOcupado(false) }
  }
  const pastaExtra = async (definir: boolean) => {
    setErro('')
    try { await window.api.invoke('backup:pasta-extra', token, definir); await recarregar() } catch (e) { setErro(mensagemDe(e)) }
  }
  const restaurar = async (b: InfoBackup) => {
    try { await window.api.invoke('backup:restaurar', token, b.nome); setRestaurando(null); setAviso('Restaurando… o programa vai reiniciar.') } catch (e) { setErro(mensagemDe(e)); setRestaurando(null) }
  }

  const h = horasDesde(painel?.ultimoEm ?? null)
  const atrasado = painel !== null && (h === null || h > 36)
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col gap-4 px-8 pb-10 pt-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold tracking-tight">Backup</h1>
        <button type="button" disabled={ocupado} onClick={() => void agora()} className="h-10 rounded-lg bg-marinho px-4 text-sm font-semibold text-white disabled:opacity-50">{ocupado ? 'Fazendo…' : 'Fazer backup agora'}</button>
      </div>
      {aviso && <p role="status" className="rounded-lg bg-marinho-cl px-4 py-2 text-sm font-medium text-marinho">{aviso}</p>}
      {erro && <p role="alert" className="rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{erro}</p>}

      <div className="grid grid-cols-2 gap-4 max-[1000px]:grid-cols-1">
        <section className={`cartao p-5 ${atrasado ? 'border-vermelho/40' : ''}`}>
          <h2 className="mb-1 text-[15px] font-bold">Último backup</h2>
          {painel?.ultimoEm ? <p className="text-2xl font-bold">{dataHora(painel.ultimoEm)}</p> : <p className="text-2xl font-bold text-vermelho">Nenhum ainda</p>}
          <p className={`mt-1 text-sm ${atrasado ? 'font-semibold text-vermelho' : 'text-suave'}`}>{atrasado ? 'Faz mais de um dia e meio sem backup. Faça um agora.' : 'O sistema faz um por dia, ao abrir, e outro cada vez que o caixa é fechado.'}</p>
          <p className="mt-3 text-xs text-suave">Ficam guardados os 30 mais recentes em: <code className="break-all">{painel?.pasta}</code></p>
        </section>
        <section className="cartao p-5">
          <h2 className="mb-1 text-[15px] font-bold">Cópia extra (recomendado)</h2>
          <p className="text-sm text-suave">Se o computador queimar, o backup que está nele queima junto. Escolha um pen drive ou uma pasta sincronizada (OneDrive, Google Drive) para receber uma cópia de cada backup.</p>
          <p className="mt-3 break-all text-sm font-semibold">{painel?.pastaExtra ?? <span className="font-normal text-vermelho">Nenhuma pasta escolhida</span>}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => void pastaExtra(true)} className="h-9 rounded-lg border border-linha bg-papel px-3 text-[13px] font-semibold shadow-cartao hover:border-[#c9cedd]">{painel?.pastaExtra ? 'Trocar pasta' : 'Escolher pasta…'}</button>
            {painel?.pastaExtra && <button type="button" onClick={() => void pastaExtra(false)} className="h-9 rounded-lg border border-linha bg-papel px-3 text-[13px] font-semibold text-vermelho shadow-cartao hover:border-[#c9cedd]">Remover</button>}
          </div>
        </section>
      </div>

      <div className="cartao overflow-hidden">
        <table className="tabela">
          <thead><tr><th>Data e hora</th><th>Tipo</th><th className="text-right">Tamanho</th><th className="text-right">Ações</th></tr></thead>
          <tbody>
            {painel?.backups.map((b) => (
              <tr key={b.nome}>
                <td className="font-semibold">{dataHora(b.criadoEm)}</td>
                <td>{ROTULO[b.tipo]}</td>
                <td className="text-right tabular-nums text-suave">{tamanho(b.tamanhoBytes)}</td>
                <td className="text-right"><button type="button" onClick={() => setRestaurando(b)} className="h-9 rounded-lg border border-linha bg-papel px-3 text-[13px] font-semibold shadow-cartao hover:border-[#c9cedd]">Restaurar</button></td>
              </tr>
            ))}
            {painel && painel.backups.length === 0 && <tr><td colSpan={4} className="py-10 text-center text-suave">Nenhum backup ainda. Toque em “Fazer backup agora”.</td></tr>}
          </tbody>
        </table>
      </div>

      {sessao.usuario.perfilId === 'admin' && <ZerarSistema token={sessao.token} />}

      {restaurando && (
        <Janela titulo="Restaurar este backup?" aoFechar={() => setRestaurando(null)}>
          <p>Backup de <b>{dataHora(restaurando.criadoEm)}</b>.</p>
          <p className="mt-2 rounded-lg bg-aviso-cl px-4 py-3 text-sm text-aviso">Tudo o que foi feito <b>depois</b> dessa data (vendas, estoque, cadastros) deixa de aparecer. Antes de trocar, o sistema guarda uma cópia do estado de agora, então dá para desfazer. O programa vai reiniciar.</p>
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={() => setRestaurando(null)} className="h-11 flex-1 rounded-lg border border-linha font-semibold">Voltar</button>
            <button type="button" onClick={() => void restaurar(restaurando)} className="h-11 flex-1 rounded-lg bg-vermelho font-bold text-white">Restaurar e reiniciar</button>
          </div>
        </Janela>
      )}
    </div>
  )
}

/** Antes de começar a usar de verdade: apaga o movimento de teste e mantém o cadastro. */
function ZerarSistema({ token }: { token: string }) {
  const [aberto, setAberto] = useState<false | 'tudo' | 'vendas'>(false)
  const [txt, setTxt] = useState('')
  const [erro, setErro] = useState('')
  const [rodando, setRodando] = useState(false)
  const [feito, setFeito] = useState('')
  const zerar = async () => {
    setErro(''); setRodando(true)
    try { const r = await window.api.invoke('sistema:zerar', token, txt, aberto || 'tudo'); setFeito(`Pronto! ${r.apagados} registros de teste apagados. O programa vai reiniciar a tela.`); setTimeout(() => window.location.reload(), 3500) }
    catch (e) { setErro(mensagemDe(e)) } finally { setRodando(false) }
  }
  return (
    <section className="cartao border-l-4 border-vermelho p-5">
      <h2 className="text-lg font-bold">Zerar dados de teste</h2>
      <p className="mt-1 text-sm text-suave">Use uma vez, antes de começar a vender de verdade. Apaga vendas, caixas, sangrias, estoque, despesas, contas a pagar, fiado, chat e auditoria. <b>Mantém</b> loja, configuração, produtos, preços, fotos, custos, promoções, funcionários e clientes. Faz um backup antes.</p>
      {!aberto ? <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setAberto('vendas')} className="h-10 rounded-lg border border-vermelho px-4 text-sm font-bold text-vermelho">Zerar só vendas e caixas…</button>
          <button type="button" onClick={() => setAberto('tudo')} className="h-10 rounded-lg border border-vermelho px-4 text-sm font-bold text-vermelho">Zerar tudo…</button>
        </div> : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="w-full text-sm font-semibold">{aberto === 'vendas' ? 'Apaga só vendas, caixas e sangrias. O estoque volta ao que era antes das vendas; entradas, financeiro e cadastros ficam.' : 'Apaga todo o movimento: vendas, caixas, estoque, financeiro, fiado, chat e auditoria.'}</p>
          <input value={txt} onChange={(e) => setTxt(e.target.value)} aria-label="Digite ZERAR para confirmar" placeholder="Digite ZERAR" className="h-11 w-48 rounded-lg border border-linha px-3 font-bold uppercase" />
          <button type="button" disabled={rodando || txt.trim().toUpperCase() !== 'ZERAR'} onClick={() => void zerar()} className="h-11 rounded-lg bg-vermelho px-5 font-bold text-white disabled:opacity-40">{rodando ? 'Zerando…' : 'Zerar agora'}</button>
          <button type="button" onClick={() => { setAberto(false); setTxt(''); setErro('') }} className="h-11 rounded-lg px-4 font-semibold ring-1 ring-linha">Cancelar</button>
        </div>
      )}
      {erro && <p role="alert" className="mt-2 text-sm font-semibold text-vermelho">{erro}</p>}
      {feito && <p className="mt-2 text-sm font-semibold text-ok">{feito}</p>}
    </section>
  )
}
