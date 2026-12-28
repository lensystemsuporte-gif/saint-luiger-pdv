import { describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { criarAuth } from '../src/main/servicos/auth'
import { criarCaixa } from '../src/main/servicos/caixa'
import { criarProdutos } from '../src/main/servicos/produtos'
import { novoId } from '../src/main/servicos/base'
import { hashPin } from '../src/core/pin'
import { conferirPagamento, lerDesconto, lerQuantidade, somaItens, totalItem } from '../src/core/vendas'
import { bancoConfigurado, lojaPadrao } from './ajuda'

function ambiente() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const prod = criarProdutos(db, auth, relogio.agora)
  const caixa = criarCaixa(db, auth, relogio.agora)
  const admin = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const r = auth.entrar(admin.id, '482915')
  if (!r.ok) throw new Error('login')
  const adm = r.sessao.token
  const picole = prod.salvar(adm, { nome: 'Picolé', categoriaId: null, unidade: 'UN', precoCentavos: 199, custoCentavos: 90, fornecedor: '', ativo: true, codigos: ['111111'] })
  const acai = prod.salvar(adm, { nome: 'Açaí', categoriaId: null, unidade: 'KG', precoCentavos: 5990, custoCentavos: 3000, fornecedor: '', ativo: true, codigos: ['222222'] })
  if (!picole.ok || !acai.ok) throw new Error('produtos')
  const usuario = (codigo: number, perfil: string, pin: string): string => {
    const id = novoId()
    const t = relogio.agora().toISOString()
    db.prepare('INSERT INTO usuarios (id, codigo, nome, perfil_id, loja_id, pin_hash, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?)').run(id, codigo, 'Func ' + codigo, perfil, lojaPadrao(db), hashPin(pin), t, t)
    const e = auth.entrar(id, pin)
    if (!e.ok) throw new Error('login')
    return e.sessao.token
  }
  return { db, relogio, caixa, adm, picole: picole.id, acai: acai.id, usuario }
}
const venda = (itens: { produtoId: string; qtdMilli: number }[], pagamentos: { forma: 'dinheiro' | 'pix' | 'cartao_debito' | 'cartao_credito'; valorCentavos: number }[], id = randomUUID()) => ({ id, itens, pagamentos })

describe('regras de venda (puras)', () => {
  it('total do item arredonda ao centavo', () => {
    expect(totalItem(199, 3000)).toBe(597)
    expect(totalItem(5990, 350)).toBe(2097) // 0,350 kg × 59,90 = 20,965
    expect(somaItens([{ precoCentavos: 199, qtdMilli: 1000 }, { precoCentavos: 349, qtdMilli: 2000 }])).toBe(897)
  })
  it('lê quantidade por unidade e por peso', () => {
    expect(lerQuantidade('3', 'UN')).toBe(3000)
    expect(lerQuantidade('0', 'UN')).toBeNull()
    expect(lerQuantidade('1,5', 'UN')).toBeNull()
    expect(lerQuantidade('0,350', 'KG')).toBe(350)
    expect(lerQuantidade('350', 'KG')).toBe(350)
    expect(lerQuantidade('2', 'KG')).toBe(2000)
    expect(lerQuantidade('1,5', 'KG')).toBe(1500)
    expect(lerQuantidade('abc', 'KG')).toBeNull()
  })
  it('troco só sai do dinheiro e pagamento tem de cobrir o total', () => {
    expect(conferirPagamento(1000, [{ forma: 'dinheiro', valorCentavos: 2000 }])).toEqual({ ok: true, troco: 1000, dinheiroLiquido: 1000, dinheiroRecebido: 2000 })
    expect(conferirPagamento(1000, [{ forma: 'pix', valorCentavos: 600 }, { forma: 'dinheiro', valorCentavos: 500 }])).toEqual({ ok: true, troco: 100, dinheiroLiquido: 400, dinheiroRecebido: 500 })
    expect(conferirPagamento(1000, [{ forma: 'cartao_credito', valorCentavos: 1500 }]).ok).toBe(false)
    expect(conferirPagamento(1000, [{ forma: 'dinheiro', valorCentavos: 900 }]).ok).toBe(false)
    expect(conferirPagamento(1000, []).ok).toBe(false)
    expect(conferirPagamento(1000, [{ forma: 'pix', valorCentavos: 1000 }, { forma: 'dinheiro', valorCentavos: 100 }]).ok).toBe(false) // troco maior que o dinheiro
  })
})

describe('desconto digitado', () => {
  it('aceita porcentagem e reais, recusa o inválido e o que zera a venda', () => {
    expect(lerDesconto('10%', 2000)).toBe(200)
    expect(lerDesconto('2,50', 2000)).toBe(250)
    expect(lerDesconto('R$ 3', 2000)).toBe(300)
    expect(lerDesconto('', 2000)).toBe(0)
    expect(lerDesconto('0', 2000)).toBeNull()
    expect(lerDesconto('abc', 2000)).toBeNull()
    expect(lerDesconto('100%', 2000)).toBeNull()
    expect(lerDesconto('20', 2000)).toBeNull()
  })
})

describe('caixa', () => {
  it('abre com número sequencial a partir de 10000001 e só um por computador', () => {
    const { caixa, adm } = ambiente()
    expect(caixa.atual(adm)).toBeNull()
    const c = caixa.abrir(adm, 5000)
    expect(c.numero).toBe(10000001)
    expect(caixa.atual(adm)?.valorInicialCentavos).toBe(5000)
    expect(() => caixa.abrir(adm, 0)).toThrow(/já existe/i)
  })
  it('fechar e abrir de novo dá o próximo número', () => {
    const { caixa, adm } = ambiente()
    caixa.abrir(adm, 0)
    caixa.fechar(adm, 0)
    expect(caixa.abrir(adm, 0).numero).toBe(10000002)
  })
  it('não vende com o caixa fechado', () => {
    const { caixa, adm, picole } = ambiente()
    expect(() => caixa.registrarVenda(adm, venda([{ produtoId: picole, qtdMilli: 1000 }], [{ forma: 'dinheiro', valorCentavos: 199 }]))).toThrow(/abra o caixa/i)
  })
})

describe('venda', () => {
  it('usa o preço do banco, calcula o troco e grava tudo', () => {
    const { db, caixa, adm, picole, acai } = ambiente()
    caixa.abrir(adm, 5000)
    const r = caixa.registrarVenda(adm, venda([{ produtoId: picole, qtdMilli: 3000 }, { produtoId: acai, qtdMilli: 350 }], [{ forma: 'dinheiro', valorCentavos: 3000 }]))
    expect(r.totalCentavos).toBe(597 + 2097)
    expect(r.trocoCentavos).toBe(3000 - 2694)
    expect(r.numero).toBe(1)
    const itens = db.prepare('SELECT nome, qtd_milli q, total_centavos t FROM venda_itens ORDER BY nome').all() as { nome: string; q: number; t: number }[]
    expect(itens.map((i) => [i.nome, i.q, i.t])).toEqual([['Açaí', 350, 2097], ['Picolé', 3000, 597]])
    const pg = db.prepare('SELECT forma, valor_centavos v, recebido_centavos r FROM venda_pagamentos').all() as { forma: string; v: number; r: number }[]
    expect(pg).toEqual([{ forma: 'dinheiro', v: 2694, r: 3000 }])
  })
  it('a mesma venda reenviada não duplica (queda de energia / duplo toque)', () => {
    const { db, caixa, adm, picole } = ambiente()
    caixa.abrir(adm, 0)
    const v = venda([{ produtoId: picole, qtdMilli: 1000 }], [{ forma: 'pix', valorCentavos: 199 }])
    const a = caixa.registrarVenda(adm, v)
    const b = caixa.registrarVenda(adm, v)
    expect(a.repetida).toBe(false)
    expect(b.repetida).toBe(true)
    expect(b.numero).toBe(a.numero)
    expect((db.prepare('SELECT COUNT(*) n FROM vendas').get() as { n: number }).n).toBe(1)
  })
  it('numera as vendas em sequência', () => {
    const { caixa, adm, picole } = ambiente()
    caixa.abrir(adm, 0)
    const p = [{ forma: 'pix' as const, valorCentavos: 199 }]
    const it = [{ produtoId: picole, qtdMilli: 1000 }]
    expect([1, 2, 3].map(() => caixa.registrarVenda(adm, venda(it, p)).numero)).toEqual([1, 2, 3])
  })
  it('venda inválida não grava nada', () => {
    const { db, caixa, adm, picole, acai } = ambiente()
    caixa.abrir(adm, 0)
    const falta = [{ forma: 'dinheiro' as const, valorCentavos: 100 }]
    expect(() => caixa.registrarVenda(adm, venda([{ produtoId: picole, qtdMilli: 1000 }], falta))).toThrow(/falta receber/i)
    expect(() => caixa.registrarVenda(adm, venda([{ produtoId: picole, qtdMilli: 1500 }], [{ forma: 'pix', valorCentavos: 999 }]))).toThrow(/inteira/)
    expect(() => caixa.registrarVenda(adm, venda([{ produtoId: acai, qtdMilli: -5 }], [{ forma: 'pix', valorCentavos: 100 }]))).toThrow(/inválida/)
    expect(() => caixa.registrarVenda(adm, venda([{ produtoId: 'nao-existe', qtdMilli: 1000 }], [{ forma: 'pix', valorCentavos: 100 }]))).toThrow(/disponível/)
    expect(() => caixa.registrarVenda(adm, venda([], []))).toThrow()
    expect(() => caixa.registrarVenda(adm, { id: 'x', itens: [{ produtoId: picole, qtdMilli: 1000 }], pagamentos: [] })).toThrow(/inválida/)
    expect((db.prepare('SELECT COUNT(*) n FROM vendas').get() as { n: number }).n).toBe(0)
    expect((db.prepare('SELECT COUNT(*) n FROM venda_itens').get() as { n: number }).n).toBe(0)
  })
  it('produto inativo ou excluído não vende', () => {
    const { db, caixa, adm, picole } = ambiente()
    caixa.abrir(adm, 0)
    db.prepare('UPDATE produtos SET ativo = 0 WHERE id = ?').run(picole)
    expect(() => caixa.registrarVenda(adm, venda([{ produtoId: picole, qtdMilli: 1000 }], [{ forma: 'pix', valorCentavos: 199 }]))).toThrow(/disponível/)
  })
})

describe('fechamento', () => {
  it('conta o dinheiro esperado: inicial + vendas em dinheiro (sem o troco), e mostra a diferença', () => {
    const { caixa, adm, picole } = ambiente()
    caixa.abrir(adm, 5000)
    const it = [{ produtoId: picole, qtdMilli: 10000 }] // 19,90
    caixa.registrarVenda(adm, venda(it, [{ forma: 'dinheiro', valorCentavos: 2000 }])) // troco 0,10 → entra 19,90
    caixa.registrarVenda(adm, venda(it, [{ forma: 'pix', valorCentavos: 1990 }]))
    caixa.registrarVenda(adm, venda(it, [{ forma: 'cartao_debito', valorCentavos: 1000 }, { forma: 'dinheiro', valorCentavos: 1000 }]))
    const r = caixa.resumo(adm)!
    expect(r.vendas).toBe(3)
    expect(r.totalVendidoCentavos).toBe(5970)
    expect(r.porForma).toEqual({ dinheiro: 1990 + 990, pix: 1990, cartao_debito: 1000 })
    expect(r.esperadoDinheiroCentavos).toBe(5000 + 1990 + 990)
    const f = caixa.fechar(adm, 7900)
    expect(f.diferencaCentavos).toBe(7900 - 7980)
    expect(caixa.atual(adm)).toBeNull()
  })
  it('sem contagem (padrão): fecha com o valor do sistema, sem diferença; com contagem ligada, exige contar', () => {
    const { caixa, adm, picole } = ambiente()
    expect(caixa.contagemAtiva()).toBe(false)
    caixa.abrir(adm, 5000)
    caixa.registrarVenda(adm, venda([{ produtoId: picole, qtdMilli: 10000 }], [{ forma: 'dinheiro', valorCentavos: 2000 }]))
    const f = caixa.fecharSemContagem(adm)
    expect(f.contadoCentavos).toBe(5000 + 1990)
    expect(f.diferencaCentavos).toBe(0)
    caixa.definirContagem(adm, true)
    caixa.abrir(adm, 0)
    expect(() => caixa.fecharSemContagem(adm)).toThrow(/contagem/)
  })
  it('venda cancelada não entra na conta', () => {
    const { db, caixa, adm, picole } = ambiente()
    caixa.abrir(adm, 0)
    const r = caixa.registrarVenda(adm, venda([{ produtoId: picole, qtdMilli: 1000 }], [{ forma: 'dinheiro', valorCentavos: 199 }]))
    db.prepare("UPDATE vendas SET status='cancelada' WHERE id=?").run(r.id)
    expect(caixa.resumo(adm)!.esperadoDinheiroCentavos).toBe(0)
  })
})

describe('permissões do caixa', () => {
  it('estoquista não vende nem abre caixa; operador vende e abre mas não fecha só se faltar permissão', () => {
    const { caixa, adm, usuario, picole } = ambiente()
    const est = usuario(5, 'estoquista', '1357')
    expect(() => caixa.abrir(est, 0)).toThrow(/permissão/)
    expect(() => caixa.registrarVenda(est, venda([{ produtoId: picole, qtdMilli: 1000 }], [{ forma: 'pix', valorCentavos: 199 }]))).toThrow(/permissão/)
    const op = usuario(6, 'operador', '2468')
    caixa.abrir(op, 1000)
    expect(caixa.registrarVenda(op, venda([{ produtoId: picole, qtdMilli: 1000 }], [{ forma: 'pix', valorCentavos: 199 }])).numero).toBe(1)
    expect(caixa.resumo(adm)?.vendas).toBe(1)
  })
})

describe('fechar com sangria errada', () => {
  it('fecha mesmo com a gaveta negativa e deixa desfazer a sangria lançada errado', () => {
    const { caixa, adm, picole } = ambiente()
    caixa.abrir(adm, 5000)
    caixa.registrarVenda(adm, venda([{ produtoId: picole, qtdMilli: 10000 }], [{ forma: 'dinheiro', valorCentavos: 2000 }]))
    const idErrado = caixa.movimento(adm, { tipo: 'sangria', valorCentavos: 217248, motivo: '' })
    expect(caixa.resumo(adm)!.esperadoDinheiroCentavos).toBe(5000 + 1990 - 217248)
    caixa.desfazerMovimento(adm, idErrado)
    expect(() => caixa.desfazerMovimento(adm, idErrado)).toThrow(/já foi desfeito/)
    expect(caixa.resumo(adm)!.esperadoDinheiroCentavos).toBe(5000 + 1990)
    const l = caixa.movimentosAbertos(adm)
    expect(l.find((m) => m.id === idErrado)?.desfeito).toBe(true)
    expect(l.filter((m) => m.estorno)).toHaveLength(1)
    caixa.movimento(adm, { tipo: 'sangria', valorCentavos: 900000, motivo: '' })
    const f = caixa.fecharSemContagem(adm)
    expect(f.diferencaCentavos).toBe(0)
    expect(f.contadoCentavos).toBeLessThan(0)
  })
})
