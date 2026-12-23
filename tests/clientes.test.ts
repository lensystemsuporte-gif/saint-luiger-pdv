import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarCaixa } from '../src/main/servicos/caixa'
import { criarClientes } from '../src/main/servicos/clientes'
import { criarEstoque } from '../src/main/servicos/estoque'
import { criarProdutos } from '../src/main/servicos/produtos'
import { novoId } from '../src/main/servicos/base'
import { bancoConfigurado } from './ajuda'

function amb() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const prod = criarProdutos(db, auth, relogio.agora)
  const caixa = criarCaixa(db, auth, relogio.agora)
  const est = criarEstoque(db, auth, relogio.agora)
  const cli = criarClientes(db, auth, relogio.agora)
  const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
  const adm = l.sessao.token
  const p = prod.salvar(adm, { nome: 'Picolé', categoriaId: null, unidade: 'UN', precoCentavos: 1000, custoCentavos: 400, fornecedor: '', ativo: true, codigos: [] })
  if (!p.ok) throw new Error('produto')
  est.movimentar(adm, { produtoId: p.id, tipo: 'entrada', qtdMilli: 100_000, motivo: '' })
  caixa.abrir(adm, 0)
  caixa.definirFiado(adm, true)
  const novo = (limite: number) => { const r = cli.salvar(adm, { nome: 'Maria', telefone: '', cpf: '', limiteCentavos: limite, ativo: true }); if (!r.ok) throw new Error('cli'); return r.id }
  const fiado = (clienteId: string | undefined, qtd: number) => caixa.registrarVenda(adm, { id: novoId(), itens: [{ produtoId: p.id, qtdMilli: qtd * 1000 }], pagamentos: [{ forma: 'fiado', valorCentavos: qtd * 1000 }], clienteId })
  return { db, cli, caixa, adm, novo, fiado }
}

describe('clientes e fiado', () => {
  it('cadastro valida nome, CPF e limite', () => {
    const a = amb()
    expect(a.cli.salvar(a.adm, { nome: '', telefone: '', cpf: '', limiteCentavos: 0, ativo: true }).ok).toBe(false)
    expect(a.cli.salvar(a.adm, { nome: 'Ana', telefone: '', cpf: '123', limiteCentavos: 0, ativo: true }).ok).toBe(false)
    expect(a.cli.salvar(a.adm, { nome: 'Ana', telefone: '', cpf: '', limiteCentavos: -5, ativo: true }).ok).toBe(false)
  })
  it('venda no fiado soma na dívida e respeita o limite', () => {
    const a = amb(); const id = a.novo(5000)
    a.fiado(id, 3) // 30,00
    expect(a.cli.listar(a.adm)[0].saldoCentavos).toBe(3000)
    expect(() => a.fiado(id, 3)).toThrow(/limite/i) // +30,00 passaria de 50,00
    a.fiado(id, 2) // +20,00 = 50,00, cabe
    expect(a.cli.listar(a.adm)[0].saldoCentavos).toBe(5000)
  })
  it('fiado exige cliente, ativo e com limite', () => {
    const a = amb()
    expect(() => a.fiado(undefined, 1)).toThrow(/cliente/i)
    const semLimite = a.novo(0)
    expect(() => a.fiado(semLimite, 1)).toThrow(/limite/i)
  })
  it('venda no fiado cancelada devolve o saldo', () => {
    const a = amb(); const id = a.novo(10000)
    const v = a.fiado(id, 4)
    expect(a.cli.listar(a.adm)[0].saldoCentavos).toBe(4000)
    a.caixa.cancelarVenda(a.adm, { vendaId: v.id, motivo: 'erro de digitação' })
    expect(a.cli.listar(a.adm)[0].saldoCentavos).toBe(0)
  })
  it('receber pagamento abate a dívida, não passa do devido e dinheiro entra no caixa', () => {
    const a = amb(); const id = a.novo(10000)
    a.fiado(id, 5)
    expect(() => a.cli.receber(a.adm, { clienteId: id, valorCentavos: 6000, forma: 'dinheiro' })).toThrow(/maior que a dívida/)
    a.cli.receber(a.adm, { clienteId: id, valorCentavos: 2000, forma: 'dinheiro' })
    expect(a.cli.listar(a.adm)[0].saldoCentavos).toBe(3000)
    expect(a.cli.movimentos(a.adm, id).map((m) => m.tipo)).toEqual(['pagamento', 'fiado'])
    const sup = a.db.prepare("SELECT SUM(valor_centavos) AS t FROM caixa_movimentos WHERE tipo = 'suprimento'").get() as { t: number }
    expect(sup.t).toBe(2000)
    a.cli.receber(a.adm, { clienteId: id, valorCentavos: 3000, forma: 'pix' })
    expect(a.cli.listar(a.adm)[0].saldoCentavos).toBe(0)
  })
  it('fiado não vira pagamento da venda (não conta como dinheiro recebido)', () => {
    const a = amb(); const id = a.novo(10000)
    a.fiado(id, 2)
    expect((a.db.prepare('SELECT COUNT(*) AS n FROM venda_pagamentos').get() as { n: number }).n).toBe(0)
  })
})

describe('fiado desligado', () => {
  it('começa ligado só quando o dono liga; desligado recusa a venda no fiado', () => {
    const a = amb()
    const id = a.novo(100_00)
    a.caixa.definirFiado(a.adm, false)
    expect(a.caixa.fiadoAtivo()).toBe(false)
    expect(() => a.fiado(id, 1)).toThrow(/desligado/)
    a.caixa.definirFiado(a.adm, true)
    expect(a.fiado(id, 1).totalCentavos).toBe(1000)
  })
})
