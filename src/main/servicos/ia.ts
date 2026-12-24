import type { Banco } from '../db/banco'
import type { Auth } from './auth'
import type { Http } from './nuvem'
import { ErroNegocio, lerConfig } from './base'
import type { AcaoIA, MensagemIA, RespostaIA, ResultadoSalvar } from '../../shared/ipc'

interface Pendente { acao: AcaoIA & Record<string, unknown>; usuarioId: string; expira: number }
interface Deps {
  salvarLancamento: (token: string, d: { tipo: 'receita' | 'despesa'; categoria: string; descricao: string; valorCentavos: number; data: string }) => ResultadoSalvar
  salvarProduto: (token: string, d: never) => ResultadoSalvar
  entradaLote?: (token: string, itens: { produtoId: string; qtdMilli: number }[], motivo: string) => { itens: number }
}

/**
 * Assistente de IA no computador da loja.
 * A pergunta vai para a função "ia" na nuvem com o login deste computador; a chave da IA nunca fica aqui.
 * Ações propostas pela IA ficam guardadas aqui e só são feitas quando o funcionário confirma,
 * pelos mesmos serviços (e permissões) das telas normais.
 */
export function criarIA(db: Banco, auth: Auth, acesso: () => Promise<string | null>, op: { http: Http; url: string; chavePublica: string }, deps: Deps) {
  const pendentes = new Map<string, Pendente>()

  async function perguntar(token: string, mensagens: unknown): Promise<RespostaIA> {
    const s = auth.exigirPermissao(token, 'ia.usar')
    if (!Array.isArray(mensagens) || !mensagens.length || mensagens.length > 40) throw new ErroNegocio('Mensagem inválida.')
    const msgs: MensagemIA[] = mensagens
      .filter((m): m is MensagemIA => !!m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-16).map((m) => ({ role: m.role, content: m.content.slice(0, 3000) }))
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') throw new ErroNegocio('Escreva a pergunta.')
    if (!op.url) return { ok: false, mensagem: 'A IA precisa da nuvem, e este computador não está ligado a ela.' }
    const tk = await acesso()
    if (!tk) return { ok: false, mensagem: 'Este computador não está conectado à nuvem (Administração → Nuvem).' }
    const nivel = s.permissoes.includes('produtos.custo') && s.permissoes.includes('financeiro.ver') ? 'dono' : 'operacao'
    let r: { status: number; json(): Promise<unknown> }
    try {
      r = await op.http(`${op.url}/functions/v1/ia`, { method: 'POST', headers: { apikey: op.chavePublica, Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ mensagens: msgs, nivel, quem: s.usuario.nome }) })
    } catch { return { ok: false, mensagem: 'Sem internet agora. Tente de novo.' } }
    const j = (await r.json().catch(() => ({}))) as { resposta?: unknown; acoes?: unknown; erro?: unknown }
    if (r.status < 200 || r.status >= 300) return { ok: false, mensagem: typeof j.erro === 'string' ? j.erro : r.status === 404 ? 'A IA ainda não foi ligada na nuvem. Fale com a LenCode.' : 'A IA não respondeu. Tente de novo.' }
    const agoraMs = Date.now()
    for (const [k, p] of pendentes) if (p.expira < agoraMs) pendentes.delete(k)
    const lojaAqui = lerConfig(db, 'terminal_loja_id')
    const acoes: AcaoIA[] = []
    for (const a of Array.isArray(j.acoes) ? j.acoes.slice(0, 20) : []) {
      if (!a || typeof a !== 'object') continue
      const x = a as Record<string, unknown>
      if (!['lancamento', 'preco', 'custo', 'produto', 'estoque'].includes(String(x.tipo)) || typeof x.resumo !== 'string') continue
      const id = crypto.randomUUID()
      const outraLoja = x.tipo === 'lancamento' && x.loja_id !== lojaAqui
      const acao = { ...x, id, tipo: x.tipo as AcaoIA['tipo'], resumo: x.resumo.slice(0, 200), aviso: outraLoja ? 'É de outra loja: faça pelo app do dono.' : undefined }
      pendentes.set(id, { acao, usuarioId: s.usuario.id, expira: agoraMs + 30 * 60_000 })
      const detalhe = typeof x.detalhe === 'string' ? x.detalhe.slice(0, 6000) : undefined
      acoes.push({ id, tipo: acao.tipo, resumo: acao.resumo, aviso: acao.aviso, detalhe })
    }
    return { ok: true, resposta: typeof j.resposta === 'string' ? j.resposta.slice(0, 8000) : '', acoes }
  }

  function executar(token: string, id: string): ResultadoSalvar {
    const s = auth.sessaoAtual(token)
    if (!s) throw new ErroNegocio('Sessão expirada. Entre novamente.')
    if (!s.permissoes.includes('ia.usar')) throw new ErroNegocio('Sem permissão para usar a IA.')
    const p = pendentes.get(id)
    if (!p || p.expira < Date.now() || p.usuarioId !== s.usuario.id) throw new ErroNegocio('Esta sugestão expirou. Pergunte de novo.')
    const a = p.acao
    let r: ResultadoSalvar
    if (a.tipo === 'lancamento') {
      if (a.loja_id !== lerConfig(db, 'terminal_loja_id')) throw new ErroNegocio('Este lançamento é de outra loja. Faça pelo app do dono.')
      r = deps.salvarLancamento(token, { tipo: a.lancamento_tipo === 'receita' ? 'receita' : 'despesa', categoria: String(a.categoria ?? 'Outros'), descricao: `${String(a.descricao || a.categoria || '')} · pela IA`.slice(0, 120), valorCentavos: Number(a.valor_centavos), data: String(a.data) })
    } else if (a.tipo === 'estoque') {
      if (!deps.entradaLote) throw new ErroNegocio('Entrada de estoque indisponível.')
      const brutos = Array.isArray(a.itens) ? (a.itens as { produto_id?: unknown; nome?: unknown; quantidade?: unknown }[]) : []
      const faltam: string[] = []
      const itens = brutos.flatMap((x) => {
        const p = db.prepare('SELECT id FROM produtos WHERE id = ? AND excluido_em IS NULL').get(String(x.produto_id)) as { id: string } | undefined
        if (!p) { faltam.push(String(x.nome ?? '?')); return [] }
        return [{ produtoId: p.id, qtdMilli: Math.round(Number(x.quantidade) * 1000) }]
      })
      if (faltam.length) throw new ErroNegocio(`Ainda não chegaram neste computador: ${faltam.slice(0, 5).join(', ')}${faltam.length > 5 ? '…' : ''}. Espere 1 minuto e confirme de novo.`)
      const res = deps.entradaLote(token, itens, `${String(a.motivo ?? 'Entrada de mercadoria')} · pela IA`.slice(0, 120))
      r = { ok: true, id: String(res.itens) }
    } else if (a.tipo === 'produto') {
      const cat = typeof a.categoria_id === 'string' && db.prepare('SELECT 1 FROM categorias WHERE id = ?').get(a.categoria_id) ? a.categoria_id : null
      r = deps.salvarProduto(token, { nome: String(a.nome ?? ''), categoriaId: cat, unidade: a.unidade === 'KG' ? 'KG' : 'UN', precoCentavos: Number(a.preco_centavos), custoCentavos: s.permissoes.includes('produtos.custo') ? Number(a.custo_centavos ?? 0) : 0, fornecedor: '', ativo: true, codigos: typeof a.codigo === 'string' && a.codigo ? [a.codigo] : [] } as never)
    } else {
      const row = db.prepare('SELECT id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo FROM produtos WHERE id = ? AND excluido_em IS NULL').get(String(a.produto_id)) as
        { id: string; nome: string; categoria_id: string | null; unidade: 'UN' | 'KG'; preco_centavos: number; custo_centavos: number; fornecedor: string; ativo: number } | undefined
      if (!row) throw new ErroNegocio('Produto não encontrado neste computador.')
      const codigos = (db.prepare('SELECT codigo FROM produto_codigos_barras WHERE produto_id = ?').all(row.id) as { codigo: string }[]).map((c) => c.codigo)
      const d = { id: row.id, nome: row.nome, categoriaId: row.categoria_id, unidade: row.unidade, precoCentavos: row.preco_centavos, custoCentavos: row.custo_centavos, fornecedor: row.fornecedor, ativo: !!row.ativo, codigos }
      if (a.tipo === 'preco') d.precoCentavos = Number(a.preco_centavos)
      else { if (!s.permissoes.includes('produtos.custo')) throw new ErroNegocio('Sem permissão para mudar o custo.'); d.custoCentavos = Number(a.custo_centavos) }
      r = deps.salvarProduto(token, d as never)
    }
    if (r.ok) pendentes.delete(id)
    return r
  }

  return { perguntar, executar }
}
