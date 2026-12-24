import { describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { criarAuth } from '../src/main/servicos/auth'
import { criarCaixa } from '../src/main/servicos/caixa'
import { criarEstoque } from '../src/main/servicos/estoque'
import { criarProdutos } from '../src/main/servicos/produtos'
import { novoId } from '../src/main/servicos/base'
import { hashPin } from '../src/core/pin'
import { bancoConfigurado, lojaPadrao } from './ajuda'

const PIN_GERENTE = '135790'
function ambiente() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const prod = criarProdutos(db, auth, relogio.agora)
  const caixa = criarCaixa(db, auth, relogio.agora)
  const est = criarEstoque(db, auth, relogio.agora)
  const admin = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const l = auth.entrar(admin.id, '482915')
  if (!l.ok) throw new Error('login')
  const adm = l.sessao.token
  const p = prod.salvar(adm, { nome: 'Picolé', categoriaId: null, unidade: 'UN', precoCentavos: 1000, custoCentavos: 400, fornecedor: '', ativo: true, codigos: [] })
  if (!p.ok) throw new Error('produto')
  est.movimentar(adm, { produtoId: p.id, tipo: 'entrada', qtdMilli: 50_000, motivo: '' })
  const usuario = (codigo: number, perfil: string, pin: string): { id: string; token: string } => {
    const id = novoId()
    const t = relogio.agora().toISOString()
    db.prepare('INSERT INTO usuarios (id, codigo, nome, perfil_id, loja_id, pin_hash, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?)').run(id, codigo, 'Func ' + codigo, perfil, lojaPadrao(db), hashPin(pin), t, t)
    const e = auth.entrar(id, pin)
    if (!e.ok) throw new Error('login')
    return { id, token: e.sessao.token }
  }
  const gerente = usuario(2, 'gerente', PIN_GERENTE)
  const op = usuario(3, 'operador', '2468')
  caixa.abrir(adm, 10_000)
  const saldo = () => est.saldos(adm).find((s) => s.produtoId === p.id)!.saldoMilli
  const vender = (token: string, extra: object = {}, qtd = 1000, id = randomUUID()) =>
    caixa.registrarVenda(token, { id, itens: [{ produtoId: p.id, qtdMilli: qtd }], pagamentos: [{ forma: 'dinheiro', valorCentavos: 5000 }], ...extra } as never)
  return { db, relogio, caixa, adm, gerente, op, saldo, vender, auth }
}

describe('desconto', () => {
  it('operador sem PIN não dá desconto; com PIN de gerente dá e fica registrado quem autorizou', () => {
    const { db, op, gerente, vender } = ambiente()
    expect(() => vender(op.token, { desconto: { centavos: 100, motivo: 'cliente antigo' } })).toThrow(/autorização/i)
    expect(() => vender(op.token, { desconto: { centavos: 100, motivo: 'x' }, pinGerente: '000000' })).toThrow(/incorreto/i)
    const r = vender(op.token, { desconto: { centavos: 150, motivo: 'cliente antigo' }, pinGerente: PIN_GERENTE })
    expect(r.totalCentavos).toBe(850)
    expect(r.trocoCentavos).toBe(5000 - 850)
    const v = db.prepare('SELECT subtotal_centavos s, desconto_centavos d, total_centavos t, desconto_autorizado_por a, operador_id o FROM vendas').get() as { s: number; d: number; t: number; a: string; o: string }
    expect([v.s, v.d, v.t]).toEqual([1000, 150, 850])
    expect(v.a).toBe(gerente.id)
    expect(v.o).toBe(op.id)
  })
  it('quem já tem a permissão não precisa de PIN, e desconto não pode zerar a venda', () => {
    const { gerente, vender } = ambiente()
    expect(vender(gerente.token, { desconto: { centavos: 100, motivo: '' } }).totalCentavos).toBe(900)
    expect(() => vender(gerente.token, { desconto: { centavos: 1000, motivo: '' } })).toThrow(/menor/)
    expect(() => vender(gerente.token, { desconto: { centavos: -5, motivo: '' } })).toThrow(/inválido/)
  })
  it('o PIN nunca vai para a auditoria', () => {
    const { db, op, vender } = ambiente()
    vender(op.token, { desconto: { centavos: 100, motivo: 'x' }, pinGerente: PIN_GERENTE })
    const todas = JSON.stringify(db.prepare('SELECT * FROM auditoria').all())
    expect(todas).not.toContain(PIN_GERENTE)
    expect(todas).toContain('AUTORIZACAO_OK')
  })
  it('5 PINs errados bloqueiam por 1 minuto, até o PIN certo', () => {
    const { relogio, op, vender } = ambiente()
    for (let i = 0; i < 5; i++) expect(() => vender(op.token, { desconto: { centavos: 100, motivo: 'x' }, pinGerente: '111111' })).toThrow()
    expect(() => vender(op.token, { desconto: { centavos: 100, motivo: 'x' }, pinGerente: PIN_GERENTE })).toThrow(/bloqueada/i)
    relogio.avancar(61_000)
    expect(vender(op.token, { desconto: { centavos: 100, motivo: 'x' }, pinGerente: PIN_GERENTE }).totalCentavos).toBe(900)
  })
  it('reenviar a mesma venda com desconto não pede PIN de novo nem duplica', () => {
    const { db, op, vender } = ambiente()
    const id = randomUUID()
    vender(op.token, { desconto: { centavos: 100, motivo: 'x' }, pinGerente: PIN_GERENTE }, 1000, id)
    expect(vender(op.token, { desconto: { centavos: 100, motivo: 'x' } }, 1000, id).repetida).toBe(true)
    expect((db.prepare('SELECT COUNT(*) n FROM vendas').get() as { n: number }).n).toBe(1)
  })
})

describe('cancelamento', () => {
  it('cancela com motivo e autorização, devolve o estoque e tira da conta do caixa', () => {
    const { caixa, adm, op, vender, saldo } = ambiente()
    const r = vender(op.token, {}, 3000)
    expect(saldo()).toBe(47_000)
    expect(caixa.resumo(adm)!.esperadoDinheiroCentavos).toBe(10_000 + 3000)
    expect(() => caixa.cancelarVenda(op.token, { vendaId: r.id, motivo: 'erro de digitação' })).toThrow(/autorização/i)
    expect(() => caixa.cancelarVenda(op.token, { vendaId: r.id, motivo: 'ab', pinGerente: PIN_GERENTE })).toThrow(/motivo/)
    caixa.cancelarVenda(op.token, { vendaId: r.id, motivo: 'erro de digitação', pinGerente: PIN_GERENTE })
    expect(saldo()).toBe(50_000)
    expect(caixa.resumo(adm)!.esperadoDinheiroCentavos).toBe(10_000)
    expect(caixa.resumo(adm)!.vendas).toBe(0)
    expect(() => caixa.cancelarVenda(op.token, { vendaId: r.id, motivo: 'de novo', pinGerente: PIN_GERENTE })).toThrow(/já foi cancelada/)
    expect(caixa.vendasDoCaixa(adm)[0].status).toBe('cancelada')
  })
  it('venda de caixa já fechado não pode ser cancelada', () => {
    const { caixa, adm, gerente, vender } = ambiente()
    const r = vender(adm)
    caixa.fechar(adm, 11_000)
    caixa.abrir(adm, 0)
    expect(() => caixa.cancelarVenda(gerente.token, { vendaId: r.id, motivo: 'tarde demais' })).toThrow(/caixa que está aberto/)
  })
})

describe('movimentos de caixa', () => {
  it('sangria, suprimento e despesa mudam o dinheiro esperado', () => {
    const { caixa, adm, op, vender } = ambiente()
    vender(op.token, {}, 2000) // +20,00 em dinheiro
    caixa.movimento(op.token, { tipo: 'suprimento', valorCentavos: 5000, motivo: 'troco do banco', pinGerente: PIN_GERENTE })
    caixa.movimento(op.token, { tipo: 'sangria', valorCentavos: 8000, motivo: 'levar ao cofre', pinGerente: PIN_GERENTE })
    caixa.movimento(adm, { tipo: 'despesa', valorCentavos: 1500, motivo: 'gelo seco' })
    const r = caixa.resumo(adm)!
    expect([r.suprimentoCentavos, r.sangriaCentavos, r.despesaCentavos]).toEqual([5000, 8000, 1500])
    expect(r.esperadoDinheiroCentavos).toBe(10_000 + 2000 + 5000 - 8000 - 1500)
    expect(caixa.fechar(adm, 7500).diferencaCentavos).toBe(0)
  })
  it('operador faz sangria sem PIN; exige motivo e não deixa tirar mais do que tem na gaveta', () => {
    const { caixa, adm, op } = ambiente()
    expect(typeof caixa.movimento(op.token, { tipo: 'sangria', valorCentavos: 100, motivo: 'cofre' })).toBe('string')
    expect(() => caixa.movimento(adm, { tipo: 'sangria', valorCentavos: 100, motivo: '' })).toThrow(/motivo/)
    expect(() => caixa.movimento(adm, { tipo: 'sangria', valorCentavos: 10_001, motivo: 'cofre' })).toThrow(/maior que o dinheiro/)
    expect(() => caixa.movimento(adm, { tipo: 'sangria', valorCentavos: 0, motivo: 'cofre' })).toThrow(/inválido/)
  })
  it('precisaAutorizacao: operador sim, gerente não', () => {
    const { caixa, op, gerente } = ambiente()
    expect(caixa.precisaAutorizacao(op.token, 'pdv.desconto')).toBe(true)
    expect(caixa.precisaAutorizacao(gerente.token, 'pdv.desconto')).toBe(false)
  })
})
