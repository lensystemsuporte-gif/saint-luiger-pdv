import { describe, expect, it } from 'vitest'
import { criarSincronizacao } from '../src/main/servicos/sincronizacao'
import type { Http } from '../src/main/servicos/nuvem'
import { bancoConfigurado } from './ajuda'

const ID1 = '11111111-1111-4111-8111-111111111111'
const CAT = '22222222-2222-4222-8222-222222222222'

function amb() {
  const { db, relogio } = bancoConfigurado()
  const nuvem: Record<string, Record<string, unknown>[]> = { categorias: [], produtos: [], produto_codigos_barras: [], clientes: [], chat_mensagens: [], lancamentos: [], estoque_movimentos: [] }
  const urls: string[] = []
  const http: Http = async (url) => {
    urls.push(url)
    const tabela = url.split('/rest/v1/')[1].split('?')[0]
    const m = /(?:atualizado_em|criado_em)=gt\.([^&]+)/.exec(url)
    const corte = m ? decodeURIComponent(m[1]) : ''
    const col = ['produto_codigos_barras', 'estoque_movimentos'].includes(tabela) ? 'criado_em' : 'atualizado_em'
    const linhas = nuvem[tabela].filter((l) => String(l[col]) > corte)
    return { status: 200, json: async () => linhas }
  }
  const sync = criarSincronizacao(db, async () => 't', relogio.agora, { http, url: 'https://x.supabase.co', chavePublica: 'pub' })
  return { db, sync, nuvem, urls }
}
const cat = (v = 1, nome = 'Picolés', em = '2026-12-17T10:00:00+00:00') => ({ id: CAT, nome, ativa: true, criado_em: em, atualizado_em: em, versao: v })
const prod = (v: number, preco: number, em: string) => ({ id: ID1, nome: 'Gigaton', categoria_id: CAT, unidade: 'UN', preco_centavos: preco, custo_centavos: 0, fornecedor: '', foto: null, ativo: true, criado_em: em, atualizado_em: em, versao: v, excluido_em: null })

describe('sincronização: nuvem → este computador', () => {
  it('traz produto novo de outro computador, sem devolvê-lo à fila de envio', async () => {
    const a = amb()
    a.nuvem.produtos.push(prod(1, 1500, '2026-12-17T10:00:00+00:00'))
    a.nuvem.categorias.push(cat())
    a.nuvem.produto_codigos_barras.push({ codigo: '789999', produto_id: ID1, criado_em: '2026-12-17T10:00:00+00:00' })
    const r = await a.sync.puxar()
    expect(r.erro).toBe('')
    expect(r.recebidos).toBe(3)
    expect(a.db.prepare('SELECT preco_centavos AS p, ativo FROM produtos WHERE id = ?').get(ID1)).toMatchObject({ p: 1500, ativo: 1 })
    expect(a.db.prepare("SELECT produto_id AS p FROM produto_codigos_barras WHERE codigo = '789999'").get()).toMatchObject({ p: ID1 })
    // o que veio da nuvem não entra na fila de envio
    expect((a.db.prepare("SELECT COUNT(*) AS n FROM sync_outbox WHERE entidade_id IN (?,?,'789999')").get(ID1, CAT) as { n: number }).n).toBe(0)
  })
  it('segunda vez não traz nada (cursor) e preço novo da nuvem atualiza', async () => {
    const a = amb()
    a.nuvem.categorias.push(cat())
    a.nuvem.produtos.push(prod(1, 1500, '2026-12-17T10:00:00+00:00'))
    await a.sync.puxar()
    expect((await a.sync.puxar()).recebidos).toBe(0)
    a.nuvem.produtos.push({ ...prod(2, 1800, '2026-12-17T11:00:00+00:00') })
    a.nuvem.produtos.splice(0, 1)
    expect((await a.sync.puxar()).recebidos).toBe(1)
    expect((a.db.prepare('SELECT preco_centavos AS p FROM produtos WHERE id = ?').get(ID1) as { p: number }).p).toBe(1800)
  })
  it('nunca sobrescreve algo mais novo que está aqui', async () => {
    const a = amb()
    a.nuvem.categorias.push(cat())
    a.nuvem.produtos.push(prod(1, 1500, '2026-12-17T10:00:00+00:00'))
    await a.sync.puxar()
    a.db.prepare('UPDATE produtos SET preco_centavos = 2000, versao = 3 WHERE id = ?').run(ID1)
    a.nuvem.produtos.splice(0, 1, prod(2, 1700, '2026-12-17T12:00:00+00:00'))
    await a.sync.puxar()
    expect((a.db.prepare('SELECT preco_centavos AS p FROM produtos WHERE id = ?').get(ID1) as { p: number }).p).toBe(2000)
  })
  it('sem internet: não derruba, só informa', async () => {
    const { db, relogio } = bancoConfigurado()
    const http: Http = async () => { throw new Error('rede') }
    const sync = criarSincronizacao(db, async () => 't', relogio.agora, { http, url: 'https://x.supabase.co', chavePublica: 'pub' })
    const r = await sync.puxar()
    expect(r.recebidos).toBe(0)
    expect(r.erro).not.toBe('')
  })
})

describe('recebimento atualiza sem apagar (upsert)', () => {
  it('produto alterado na nuvem (ex.: custo pelo app) mantém os códigos de barras e as vendas', async () => {
    const a = amb()
    a.nuvem.categorias.push(cat())
    a.nuvem.produtos.push(prod(1, 1500, '2026-12-17T10:00:00+00:00'))
    a.nuvem.produto_codigos_barras.push({ codigo: '789999', produto_id: ID1, criado_em: '2026-12-17T10:00:00+00:00' })
    expect((await a.sync.puxar()).erro).toBe('')
    a.nuvem.produtos.splice(0, 1, { ...prod(2, 1500, '2026-12-18T10:00:00+00:00'), custo_centavos: 900 })
    expect((await a.sync.puxar()).erro).toBe('')
    expect(a.db.prepare('SELECT custo_centavos AS c FROM produtos WHERE id = ?').get(ID1)).toMatchObject({ c: 900 })
    expect((a.db.prepare("SELECT COUNT(*) AS n FROM produto_codigos_barras WHERE produto_id = ?").get(ID1) as { n: number }).n).toBe(1)
  })
})

describe('estoque lançado pelo app dos donos', () => {
  it('a entrada feita no app chega no estoque deste computador, uma vez só', async () => {
    const a = amb()
    const em = a.db.prepare('SELECT valor FROM config WHERE chave = ?').get('terminal_loja_id') as { valor: string }
    a.nuvem.categorias.push(cat())
    a.nuvem.produtos.push(prod(1, 2490, '2026-12-17T10:00:00+00:00'))
    const agoraIso = new Date().toISOString()
    a.nuvem.estoque_movimentos.push({ id: '33333333-3333-4333-8333-333333333333', loja_id: em.valor, produto_id: ID1, tipo: 'entrada', qtd_milli: 24000, motivo: 'Cadastro pelo app', usuario_id: null, referencia_id: null, criado_em: agoraIso })
    expect((await a.sync.puxar()).erro).toBe('')
    await a.sync.puxar()
    const s = a.db.prepare('SELECT COUNT(*) n, SUM(qtd_milli) q FROM estoque_movimentos WHERE produto_id = ?').get(ID1)
    expect(s).toEqual({ n: 1, q: 24000 })
    expect(a.db.prepare("SELECT COUNT(*) n FROM sync_outbox WHERE entidade = 'estoque_movimentos'").get()).toEqual({ n: 0 })
  })
  it('ajuste do app com horário um pouco anterior à última venda ainda chega, e não repete', async () => {
    const a = amb()
    const em = a.db.prepare('SELECT valor FROM config WHERE chave = ?').get('terminal_loja_id') as { valor: string }
    a.nuvem.categorias.push(cat())
    a.nuvem.produtos.push(prod(1, 2490, '2026-12-17T10:00:00+00:00'))
    const t0 = Date.now()
    const mov = (id: string, q: number, ms: number, tipo = 'ajuste') => ({ id, loja_id: em.valor, produto_id: ID1, tipo, qtd_milli: q, motivo: 'x', usuario_id: null, referencia_id: null, criado_em: new Date(t0 + ms).toISOString() })
    a.nuvem.estoque_movimentos.push(mov('44444444-4444-4444-8444-444444444444', -1000, 0, 'venda'))
    await a.sync.puxar()
    // chega depois, mas com horário 2 minutos antes da venda que já foi recebida
    a.nuvem.estoque_movimentos.push(mov('55555555-5555-4555-8555-555555555555', 6000, -120000))
    a.nuvem.estoque_movimentos.sort((x, y) => String(x.criado_em).localeCompare(String(y.criado_em)))
    expect((await a.sync.puxar()).recebidos).toBe(1)
    expect((await a.sync.puxar()).recebidos).toBe(0)
    expect(a.db.prepare('SELECT COUNT(*) n, SUM(qtd_milli) q FROM estoque_movimentos WHERE produto_id = ?').get(ID1)).toEqual({ n: 2, q: 5000 })
  })
})
