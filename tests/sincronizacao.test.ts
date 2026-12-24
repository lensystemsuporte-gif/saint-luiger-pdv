import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarCaixa } from '../src/main/servicos/caixa'
import { criarEstoque } from '../src/main/servicos/estoque'
import { criarProdutos } from '../src/main/servicos/produtos'
import { criarSincronizacao } from '../src/main/servicos/sincronizacao'
import type { Http } from '../src/main/servicos/nuvem'
import { novoId } from '../src/main/servicos/base'
import { bancoConfigurado } from './ajuda'

interface Chamada { metodo: string; url: string; corpo: Record<string, unknown> | undefined; prefer: string }

function amb(token: string | null = 't') {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const prod = criarProdutos(db, auth, relogio.agora)
  const caixa = criarCaixa(db, auth, relogio.agora)
  const est = criarEstoque(db, auth, relogio.agora)
  const chamadas: Chamada[] = []
  const regra: { responder: (c: Chamada) => number | Error } = { responder: () => 201 }
  const http: Http = async (url, init) => {
    const c: Chamada = { metodo: init.method, url: url.replace('https://x.supabase.co/rest/v1/', ''), corpo: init.body ? JSON.parse(init.body) : undefined, prefer: init.headers.Prefer }
    chamadas.push(c)
    const r = regra.responder(c)
    if (r instanceof Error) throw r
    return { status: r, json: async () => ({ message: 'boom', code: 'X' }) }
  }
  const sync = criarSincronizacao(db, async () => token, relogio.agora, { http, url: 'https://x.supabase.co', chavePublica: 'pub' })
  const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
  const adm = l.sessao.token
  const tabelas = () => chamadas.map((c) => c.url.split('?')[0])
  return { db, sync, prod, caixa, est, adm, chamadas, regra, tabelas, auth, relogio }
}
let seq = 0
const novoProduto = (a: ReturnType<typeof amb>, nome = 'Picolé') => {
  const p = a.prod.salvar(a.adm, { nome, categoriaId: null, unidade: 'UN', precoCentavos: 1000, custoCentavos: 400, fornecedor: '', ativo: true, codigos: [nome === 'Picolé' ? '789111' : `78${900000 + ++seq}`] })
  if (!p.ok) throw new Error('produto'); return p.id
}

describe('envio para a nuvem', () => {
  it('uma venda sobe na ordem certa e o que já foi enviado não é reenviado', async () => {
    const a = amb()
    const pid = novoProduto(a)
    a.caixa.abrir(a.adm, 0)
    a.caixa.registrarVenda(a.adm, { id: novoId(), itens: [{ produtoId: pid, qtdMilli: 2000 }], pagamentos: [{ forma: 'pix', valorCentavos: 2000 }] })
    const r = await a.sync.ciclo()
    expect(r.erro).toBe('')
    expect(r.pendentes).toBe(0)
    const t = a.tabelas()
    const ordem = ['produtos', 'caixa_sessoes', 'vendas', 'venda_itens', 'venda_pagamentos', 'estoque_movimentos']
    const pos = ordem.map((n) => t.indexOf(n))
    expect(pos.every((p) => p >= 0)).toBe(true)
    expect([...pos].sort((x, y) => x - y)).toEqual(pos)
    const venda = a.chamadas.find((c) => c.url.startsWith('vendas'))
    expect(venda?.prefer).toContain('ignore-duplicates')
    expect(venda?.corpo).toMatchObject({ total_centavos: 2000, status: 'concluida' })
    const antes = a.chamadas.length
    await a.sync.ciclo()
    expect(a.chamadas.length).toBe(antes)
  })

  it('converte 0/1 em verdadeiro/falso e não envia tentativas de PIN nem o administrador', async () => {
    const a = amb()
    novoProduto(a)
    await a.sync.ciclo()
    expect(a.chamadas.find((c) => c.url.startsWith('produtos'))?.corpo?.ativo).toBe(true)
    expect(a.tabelas()).not.toContain('usuarios')
    expect(a.tabelas()).not.toContain('empresa')
  })

  it('várias alterações da mesma linha viram um envio só, com a versão mais nova (POST e depois PATCH)', async () => {
    const a = amb()
    const pid = novoProduto(a)
    for (const preco of [1100, 1200, 1300]) a.prod.salvar(a.adm, { id: pid, nome: 'Picolé', categoriaId: null, unidade: 'UN', precoCentavos: preco, custoCentavos: 400, fornecedor: '', ativo: true, codigos: ['789111'] })
    await a.sync.ciclo()
    const doProduto = a.chamadas.filter((c) => c.url.startsWith('produtos'))
    expect(doProduto.map((c) => c.metodo)).toEqual(['POST', 'PATCH'])
    expect(doProduto[1].url).toMatch(/versao=lt\.4$/)
    expect(doProduto[1].corpo).toMatchObject({ preco_centavos: 1300, versao: 4 })
  })

  it('apagar um código de barras manda DELETE; trocar o código manda o novo', async () => {
    const a = amb()
    const pid = novoProduto(a)
    await a.sync.ciclo()
    a.chamadas.length = 0
    a.prod.salvar(a.adm, { id: pid, nome: 'Picolé', categoriaId: null, unidade: 'UN', precoCentavos: 1000, custoCentavos: 400, fornecedor: '', ativo: true, codigos: ['789222'] })
    await a.sync.ciclo()
    const cods = a.chamadas.filter((c) => c.url.startsWith('produto_codigos_barras'))
    expect(cods.map((c) => c.metodo).sort()).toEqual(['DELETE', 'POST'])
    expect(cods.find((c) => c.metodo === 'DELETE')?.url).toContain('codigo=eq.789111')
  })

  it('sem internet ou erro do servidor: para, mantém tudo na fila e tenta de novo depois', async () => {
    const a = amb()
    novoProduto(a); novoProduto(a, 'Outro')
    a.regra.responder = () => new Error('rede')
    const r1 = await a.sync.ciclo()
    expect(r1.enviados).toBe(0)
    expect(r1.erro).toMatch(/internet/)
    expect(a.chamadas.length).toBe(1) // parou na primeira falha
    a.regra.responder = () => 503
    expect((await a.sync.ciclo()).erro).toMatch(/503/)
    a.regra.responder = () => 201
    const r3 = await a.sync.ciclo()
    expect(r3).toMatchObject({ erro: '', pendentes: 0 })
    expect(r3.enviados).toBeGreaterThanOrEqual(4)
  })

  it('recusa definitiva: conta tentativas, depois de 5 fica com problema e a fila segue', async () => {
    const a = amb()
    novoProduto(a, 'Ruim'); a.caixa.abrir(a.adm, 0)
    a.regra.responder = (c) => (c.url.startsWith('produtos') && c.corpo?.nome === 'Ruim' ? 400 : 201)
    for (let i = 0; i < 5; i++) await a.sync.ciclo()
    const r = await a.sync.ciclo()
    expect(r.comProblema).toBeGreaterThanOrEqual(1)
    expect(a.sync.problemas()[0]).toMatchObject({ entidade: 'produtos', erro: expect.stringContaining('400') })
    expect(a.tabelas()).toContain('caixa_sessoes') // o resto passou
    a.regra.responder = () => 201
    a.sync.tentarDeNovo()
    expect((await a.sync.ciclo()).comProblema).toBe(0)
  })

  it('login e tentativas de PIN não reenviam o usuário (só a auditoria sobe); sem conexão nada é enviado', async () => {
    const a = amb()
    const conta = () => (a.db.prepare("SELECT COUNT(*) AS n FROM sync_outbox WHERE entidade = 'usuarios'").get() as { n: number }).n
    const antes = conta()
    const u = a.db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
    a.auth.entrar(u.id, '000000'); a.auth.entrar(u.id, '482915')
    expect(conta()).toBe(antes)
    const b = amb(null)
    novoProduto(b)
    expect(await b.sync.ciclo()).toMatchObject({ enviados: 0, erro: 'Sem conexão com a nuvem.' })
    expect(b.chamadas.length).toBe(0)
    expect(b.sync.contagens().pendentes).toBeGreaterThan(0)
  })

  it('histórico de outra loja não é enviado (a conta só grava o da própria loja)', async () => {
    const a = amb()
    const outra = novoId()
    a.db.prepare("INSERT INTO lojas (id, codigo, nome, criado_em, atualizado_em) VALUES (?, '02', 'Loja 02', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')").run(outra)
    a.db.prepare("INSERT INTO auditoria (id, data, loja_id, acao) VALUES (?, '2026-12-01T00:00:00Z', ?, 'LOJA_CRIADA')").run(novoId(), outra)
    const r = await a.sync.ciclo()
    expect(r.comProblema).toBe(0)
    expect(a.chamadas.filter((c) => c.url.startsWith('auditoria') && c.corpo?.loja_id === outra)).toHaveLength(0)
    expect(a.chamadas.filter((c) => c.url.startsWith('auditoria')).length).toBeGreaterThan(0)
  })
})

describe('categoria com o mesmo nome em dois computadores', () => {
  it('adota a categoria da nuvem, passa os produtos para ela e o movimento de estoque sobe depois', async () => {
    const { db, relogio } = bancoConfigurado()
    const auth = criarAuth(db, relogio.agora)
    const prod = criarProdutos(db, auth, relogio.agora)
    const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
    const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
    const t = new Date().toISOString()
    const idLocal = novoId(), idNuvem = novoId()
    db.prepare('INSERT INTO categorias (id, nome, criado_em, atualizado_em) VALUES (?,?,?,?)').run(idLocal, 'Potes 2L', t, t)
    const p = prod.salvar(l.sessao.token, { nome: 'Pote Chocolate 2L', categoriaId: idLocal, unidade: 'UN', precoCentavos: 3500, custoCentavos: 1950, fornecedor: '', ativo: true, codigos: [] })
    if (!p.ok) throw new Error('p')
    const enviados: { url: string; corpo: Record<string, unknown> }[] = []
    const http: Http = async (url, init) => {
      const u = url.replace('https://x.supabase.co/rest/v1/', '')
      if (init.method === 'GET' && u.startsWith('categorias')) return { status: 200, json: async () => [{ id: idNuvem, nome: 'potes 2l', criado_em: t, atualizado_em: t, versao: 1, excluido_em: null }] }
      if (init.method === 'POST' && u.startsWith('categorias') && init.body && JSON.parse(init.body).id === idLocal) return { status: 409, json: async () => ({ code: '23505', message: 'duplicate key value violates unique constraint "ux_categorias_nome"' }) }
      enviados.push({ url: u, corpo: init.body ? JSON.parse(init.body) : {} })
      return { status: 201, json: async () => ({}) }
    }
    const sync = criarSincronizacao(db, async () => 'tk', relogio.agora, { http, url: 'https://x.supabase.co', chavePublica: 'pub' })
    for (let i = 0; i < 3; i++) await sync.ciclo()
    expect((db.prepare('SELECT categoria_id FROM produtos WHERE id = ?').get(p.id) as { categoria_id: string }).categoria_id).toBe(idNuvem)
    expect(db.prepare('SELECT COUNT(*) n FROM categorias WHERE id = ?').get(idLocal)).toEqual({ n: 0 })
    const ultimoProduto = enviados.filter((e) => e.url.startsWith('produtos')).at(-1)
    expect(ultimoProduto?.corpo.categoria_id).toBe(idNuvem)
    expect(sync.contagens().comProblema).toBe(0)
  })
})

describe('categoria repetida vindo da nuvem', () => {
  it('ao receber, junta com a daqui sem travar o recebimento', async () => {
    const { db, relogio } = bancoConfigurado()
    const t = new Date().toISOString()
    const idLocal = novoId(), idNuvem = novoId()
    db.prepare('INSERT INTO categorias (id, nome, criado_em, atualizado_em) VALUES (?,?,?,?)').run(idLocal, 'Copões', t, t)
    const http: Http = async (url, init) => {
      const u = url.replace('https://x.supabase.co/rest/v1/', '')
      if (init.method === 'GET' && u.startsWith('categorias')) return { status: 200, json: async () => (u.includes('atualizado_em=gt') ? [] : [{ id: idNuvem, nome: 'Copões', criado_em: t, atualizado_em: t, versao: 1, excluido_em: null }]) }
      return { status: 200, json: async () => [] }
    }
    const sync = criarSincronizacao(db, async () => 'tk', relogio.agora, { http, url: 'https://x.supabase.co', chavePublica: 'pub' })
    const r = await sync.puxar()
    expect(r.erro).toBe('')
    expect((db.prepare("SELECT id FROM categorias WHERE nome = 'Copões'").get() as { id: string }).id).toBe(idNuvem)
  })
})
