import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarEstoque } from '../src/main/servicos/estoque'
import { criarIA } from '../src/main/servicos/ia'
import { criarGestao } from '../src/main/servicos/gestao'
import { criarProdutos } from '../src/main/servicos/produtos'
import { criarFuncionarios } from '../src/main/servicos/funcionarios'
import { lerConfig } from '../src/main/servicos/base'
import { bancoConfigurado } from './ajuda'

function montar(resposta: (corpo: Record<string, unknown>) => { status: number; body: unknown }) {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const adm = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const l = auth.entrar(adm.id, '482915'); if (!l.ok) throw new Error('login')
  const enviados: { url: string; headers: Record<string, string>; corpo: Record<string, unknown> }[] = []
  const http = async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
    const corpo = JSON.parse(init.body ?? '{}') as Record<string, unknown>
    enviados.push({ url, headers: init.headers, corpo })
    const r = resposta(corpo)
    return { status: r.status, json: async () => r.body }
  }
  const gestao = criarGestao(db, auth, relogio.agora)
  const produtos = criarProdutos(db, auth, relogio.agora)
  const estoque = criarEstoque(db, auth, relogio.agora)
  const ia = criarIA(db, auth, async () => 'tk-terminal', { http, url: 'https://x.supabase.co', chavePublica: 'pub' }, { salvarLancamento: gestao.salvar, salvarProduto: produtos.salvar as never, entradaLote: estoque.entradaLote })
  return { db, relogio, auth, ia, enviados, token: l.sessao.token, produtos }
}

describe('assistente de IA', () => {
  it('pergunta pela nuvem com o login do computador e nível dono para o administrador', async () => {
    const m = montar(() => ({ status: 200, body: { resposta: 'Hoje: **R$ 10,00**', acoes: [] } }))
    const r = await m.ia.perguntar(m.token, [{ role: 'user', content: 'quanto vendemos?' }])
    expect(r).toEqual({ ok: true, resposta: 'Hoje: **R$ 10,00**', acoes: [] })
    expect(m.enviados[0].url).toBe('https://x.supabase.co/functions/v1/ia')
    expect(m.enviados[0].headers.Authorization).toBe('Bearer tk-terminal')
    expect(m.enviados[0].corpo.nivel).toBe('dono')
  })

  it('ação só acontece no Confirmar, uma vez, e passa pelas permissões normais', async () => {
    const m = montar(() => ({ status: 200, body: { resposta: 'Sugiro lançar.', acoes: [{ tipo: 'lancamento', lancamento_tipo: 'despesa', valor_centavos: 38000, categoria: 'Energia', descricao: 'Luz', data: '2026-12-14', loja_id: lerConfig(m.db, 'terminal_loja_id'), resumo: 'Lançar despesa de R$ 380,00' }] } }))
    const r = await m.ia.perguntar(m.token, [{ role: 'user', content: 'lança a luz de 380' }])
    if (!r.ok) throw new Error('falhou')
    expect(m.db.prepare("SELECT COUNT(*) n FROM lancamentos").get()).toEqual({ n: 0 })
    const e = m.ia.executar(m.token, r.acoes[0].id)
    expect(e.ok).toBe(true)
    expect(m.db.prepare("SELECT tipo, categoria, valor_centavos FROM lancamentos").get()).toEqual({ tipo: 'despesa', categoria: 'Energia', valor_centavos: 38000 })
    expect(() => m.ia.executar(m.token, r.acoes[0].id)).toThrow(/expirou/)
    expect(() => m.ia.executar(m.token, 'inventado')).toThrow(/expirou/)
  })

  it('muda preço pelo serviço de produtos e recusa lançamento de outra loja', async () => {
    const p = { id: '' }
    const m = montar(() => ({ status: 200, body: { resposta: 'ok', acoes: [{ tipo: 'preco', produto_id: p.id, preco_centavos: 3990, resumo: 'Mudar preço' }, { tipo: 'lancamento', lancamento_tipo: 'despesa', valor_centavos: 100, categoria: 'Outros', data: '2026-12-14', loja_id: 'outra', resumo: 'x' }] } }))
    const c = m.produtos.salvar(m.token, { nome: 'Açaí 2L', categoriaId: null, unidade: 'UN', precoCentavos: 3490, custoCentavos: 2000, fornecedor: '', ativo: true, codigos: [] }); if (!c.ok) throw new Error(JSON.stringify(c.erros))
    p.id = c.id
    const r = await m.ia.perguntar(m.token, [{ role: 'user', content: 'muda o preço' }])
    if (!r.ok) throw new Error('falhou')
    expect(m.ia.executar(m.token, r.acoes[0].id)).toEqual({ ok: true, id: p.id })
    expect(m.db.prepare('SELECT preco_centavos FROM produtos WHERE id = ?').get(p.id)).toEqual({ preco_centavos: 3990 })
    expect(r.acoes[1].aviso).toMatch(/outra loja/)
    expect(() => m.ia.executar(m.token, r.acoes[1].id)).toThrow(/outra loja/)
  })

  it('funcionário sem a permissão não usa; com a permissão vai como operação', async () => {
    const m = montar(() => ({ status: 200, body: { resposta: 'ok', acoes: [] } }))
    const fun = criarFuncionarios(m.db, m.auth, m.relogio.agora)
    const lojaId = lerConfig(m.db, 'terminal_loja_id')!
    const s = fun.salvar(m.token, { nome: 'Maria', perfilId: 'operador', lojaId, pin: '4821' } as never); if (!s.ok) throw new Error(JSON.stringify(s.erros))
    const op = m.auth.entrar(s.id, '4821'); if (!op.ok) throw new Error('login op')
    await expect(m.ia.perguntar(op.sessao.token, [{ role: 'user', content: 'oi' }])).rejects.toThrow(/permissão/)
    fun.salvarPermissoes(m.token, s.id, [...op.sessao.permissoes, 'ia.usar'])
    const op2 = m.auth.entrar(s.id, '4821'); if (!op2.ok) throw new Error('login op2')
    const r = await m.ia.perguntar(op2.sessao.token, [{ role: 'user', content: 'tem açaí?' }])
    expect(r.ok).toBe(true)
    expect(m.enviados[0].corpo.nivel).toBe('operacao')
    expect(m.enviados[0].corpo.quem).toBe('Maria')
  })

  it('erros da nuvem viram mensagem amigável', async () => {
    const m = montar(() => ({ status: 429, body: { erro: 'Limite de 150 perguntas por dia atingido.' } }))
    expect(await m.ia.perguntar(m.token, [{ role: 'user', content: 'oi' }])).toEqual({ ok: false, mensagem: 'Limite de 150 perguntas por dia atingido.' })
    await expect(m.ia.perguntar(m.token, [])).rejects.toThrow()
  })
})

describe('IA cadastra produto', () => {
  it('só cadastra no Confirmar, com código e categoria, pelo serviço de produtos', async () => {
    const m = montar(() => ({ status: 200, body: { resposta: 'Confira.', acoes: [{ tipo: 'produto', nome: '2L Napolitano', preco_centavos: 2490, custo_centavos: 1450, unidade: 'UN', categoria_id: null, codigo: '7896256601547', resumo: 'Cadastrar 2L Napolitano' }] } }))
    const r = await m.ia.perguntar(m.token, [{ role: 'user', content: 'cadastra o napolitano' }])
    if (!r.ok) throw new Error('falhou')
    expect(m.db.prepare("SELECT COUNT(*) n FROM produtos WHERE nome = '2L Napolitano'").get()).toEqual({ n: 0 })
    expect(m.ia.executar(m.token, r.acoes[0].id).ok).toBe(true)
    const p = m.db.prepare("SELECT id, preco_centavos, custo_centavos FROM produtos WHERE nome = '2L Napolitano'").get() as { id: string; preco_centavos: number; custo_centavos: number }
    expect(p.preco_centavos).toBe(2490); expect(p.custo_centavos).toBe(1450)
    expect(m.db.prepare('SELECT produto_id FROM produto_codigos_barras WHERE codigo = ?').get('7896256601547')).toEqual({ produto_id: p.id })
  })
})

describe('IA dá entrada no estoque', () => {
  it('mostra a lista e só lança no Confirmar, pelo serviço de estoque', async () => {
    let acoes: unknown[] = []
    const m = montar(() => ({ status: 200, body: { resposta: 'Confira.', acoes } }))
    const s = m.produtos.salvar(m.token, { nome: 'Alegria Uva', categoriaId: null, unidade: 'UN', precoCentavos: 200, custoCentavos: 114, fornecedor: '', ativo: true, codigos: [] } as never)
    if (!s.ok) throw new Error('prod')
    acoes = [{ tipo: 'estoque', itens: [{ produto_id: s.id, nome: 'Alegria Uva', quantidade: 90 }], motivo: 'Nota 1768', resumo: 'Dar entrada no estoque: 1 produto', detalhe: 'Alegria Uva: +90' }]
    const r = await m.ia.perguntar(m.token, [{ role: 'user', content: 'dá entrada' }])
    if (!r.ok) throw new Error('falhou')
    expect(r.acoes[0].detalhe).toBe('Alegria Uva: +90')
    const saldo = () => (m.db.prepare('SELECT COALESCE(SUM(qtd_milli),0) q FROM estoque_movimentos WHERE produto_id = ?').get(s.id) as { q: number }).q
    expect(saldo()).toBe(0)
    expect(m.ia.executar(m.token, r.acoes[0].id).ok).toBe(true)
    expect(saldo()).toBe(90000)
    expect(() => m.ia.executar(m.token, r.acoes[0].id)).toThrow()
  })

  it('avisa quando o produto ainda não chegou neste computador', async () => {
    const m = montar(() => ({ status: 200, body: { resposta: 'ok', acoes: [{ tipo: 'estoque', itens: [{ produto_id: crypto.randomUUID(), nome: 'Gigaton Avelã', quantidade: 40 }], resumo: 'x' }] } }))
    const r = await m.ia.perguntar(m.token, [{ role: 'user', content: 'dá entrada' }])
    if (!r.ok) throw new Error('falhou')
    expect(() => m.ia.executar(m.token, r.acoes[0].id)).toThrow(/Gigaton Avelã/)
  })
})
