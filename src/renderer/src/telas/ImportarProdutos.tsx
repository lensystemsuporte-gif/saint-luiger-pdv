import { useState } from 'react'
import { MODELO_CSV } from '../../../core/importacao'
import type { ResultadoImportacao } from '../../../shared/ipc'
import { Janela } from '../componentes/Janela'
import { mensagemDe } from '../util'

/** Excel em português salva CSV em Windows-1252; Google Planilhas em UTF-8. Tenta UTF-8 e, se falhar, Windows-1252. */
function decodificar(buf: ArrayBuffer): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf) } catch { return new TextDecoder('windows-1252').decode(buf) }
}

export function ImportarProdutos({ token, aoFechar }: { token: string; aoFechar: (mudou: boolean) => void }) {
  const [csv, setCsv] = useState('')
  const [arquivo, setArquivo] = useState('')
  const [r, setR] = useState<ResultadoImportacao | null>(null)
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const escolher = async (f: File | undefined) => {
    if (!f) return
    setErro(''); setR(null); setArquivo(f.name)
    if (!/\.(csv|txt)$/i.test(f.name)) { setCsv(''); setErro('Use um arquivo .csv. No Excel: Arquivo → Salvar como → "CSV (separado por vírgulas)".'); return }
    try {
      const texto = decodificar(await f.arrayBuffer())
      setCsv(texto)
      setR(await window.api.invoke('produtos:importar', token, texto, false))
    } catch (e) { setErro(mensagemDe(e)) }
  }
  const aplicar = async () => {
    setOcupado(true); setErro('')
    try { setR(await window.api.invoke('produtos:importar', token, csv, true)) } catch (e) { setErro(mensagemDe(e)) } finally { setOcupado(false) }
  }
  /** Colou do Excel (texto com TAB). Sem cabeçalho, usa a ordem do modelo: Nome, Código, Categoria, Unidade, Preço, Custo, Fornecedor. */
  const colar = async (texto: string) => {
    setErro(''); setR(null); setArquivo('')
    let t = texto.replace(/\r/g, '').trim()
    if (!t) return
    const primeira = t.split('\n')[0].toLowerCase()
    if (!/nome/.test(primeira)) t = 'Nome\tCódigo de barras\tCategoria\tUnidade\tPreço\tCusto\tFornecedor\n' + t
    setCsv(t)
    try { setR(await window.api.invoke('produtos:importar', token, t, false)) } catch (e) { setErro(mensagemDe(e)) }
  }
  const baixarModelo = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['﻿' + MODELO_CSV], { type: 'text/csv;charset=utf-8' }))
    a.download = 'modelo-produtos.csv'; a.click(); URL.revokeObjectURL(a.href)
  }
  const problemas = r?.linhas.filter((l) => l.acao === 'erro') ?? []

  return (
    <Janela titulo="Importar produtos de planilha" aoFechar={() => aoFechar(!!r?.aplicado)} largura="max-w-2xl">
      {!r?.aplicado && (
        <div className="space-y-3 text-sm">
          <p className="text-suave">Salve sua planilha como <b>CSV</b>. Colunas aceitas: <b>Nome</b>, <b>Código de barras</b>, <b>Categoria</b>, <b>Unidade</b> (UN ou KG), <b>Preço</b>, <b>Custo</b>, <b>Fornecedor</b>. Nome e Preço são obrigatórios. Código de barras é opcional. Quem já existe (mesmo código, ou mesmo nome quando não tem código) é <b>atualizado</b>.</p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex h-10 cursor-pointer items-center rounded-lg bg-marinho px-4 font-semibold text-white">
              Escolher arquivo
              <input type="file" accept=".csv,.txt,text/csv" className="sr-only" aria-label="Arquivo da planilha" onChange={(e) => void escolher(e.target.files?.[0])} />
            </label>
            <button type="button" onClick={baixarModelo} className="h-10 rounded-lg border border-linha px-4 font-semibold">Baixar modelo</button>
            {arquivo && <span className="text-suave">{arquivo}</span>}
          </div>
          <label className="block"><span className="mb-1 block font-semibold">Ou copie as linhas no Excel (Ctrl+C) e cole aqui (Ctrl+V):</span>
            <textarea rows={4} aria-label="Colar do Excel" onPaste={(e) => { e.preventDefault(); void colar(e.clipboardData.getData('text')) }} placeholder={'Nome  Código de barras  Categoria  Unidade  Preço  Custo  Fornecedor\n(cole aqui; o cabeçalho é opcional se as colunas estiverem nessa ordem)'} className="w-full rounded-lg border border-linha bg-papel p-3 font-mono text-xs outline-none focus:border-marinho" /></label>
        </div>
      )}
      {erro && <p role="alert" className="mt-3 rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{erro}</p>}
      {r?.erroGeral && <p role="alert" className="mt-3 rounded-lg bg-vermelho/10 px-4 py-2 text-sm font-medium text-vermelho">{r.erroGeral}</p>}
      {r && !r.erroGeral && (
        <div className="mt-4 space-y-3">
          <p role="status" className="text-base font-semibold">
            {r.aplicado ? 'Importação concluída: ' : 'Vai acontecer: '}
            {r.criar} novo(s) · {r.atualizar} atualizado(s) · {r.iguais} sem mudança · {r.erros} com problema
          </p>
          {r.categoriasNovas.length > 0 && <p className="text-sm text-suave">Categorias novas: {r.categoriasNovas.join(', ')}</p>}
          {problemas.length > 0 && (
            <div className="max-h-56 overflow-auto rounded-lg border border-linha">
              <table className="tabela"><thead><tr><th>Linha</th><th>Produto</th><th>Problema</th></tr></thead>
                <tbody>{problemas.map((p) => <tr key={p.linha}><td>{p.linha}</td><td>{p.nome}</td><td className="text-vermelho">{p.mensagem}</td></tr>)}</tbody></table>
            </div>
          )}
          <div className="flex justify-end gap-2">
            {!r.aplicado && <button type="button" onClick={() => void aplicar()} disabled={ocupado || r.criar + r.atualizar === 0} className="h-11 rounded-lg bg-vermelho px-5 font-bold text-white disabled:opacity-50">{ocupado ? 'Importando…' : `Importar ${r.criar + r.atualizar} produto(s)`}</button>}
            {r.aplicado && <button type="button" onClick={() => aoFechar(true)} className="h-11 rounded-lg bg-marinho px-5 font-bold text-white">Concluir</button>}
          </div>
          {!r.aplicado && r.erros > 0 && <p className="text-xs text-suave">As linhas com problema serão puladas. Corrija na planilha e importe de novo se quiser.</p>}
        </div>
      )}
    </Janela>
  )
}
