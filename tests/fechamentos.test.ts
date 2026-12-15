import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarCaixa } from '../src/main/servicos/caixa'
import { criarEstoque } from '../src/main/servicos/estoque'
import { criarFechamentos, intervalo, relatorioPeriodo, ymd, type Impressora } from '../src/main/servicos/fechamentos'
import { criarProdutos } from '../src/main/servicos/produtos'
import { hashPin } from '../src/core/pin'
import { COLUNAS, htmlCupom, linha, linhasCaixa, linhasRelatorio } from '../src/core/comprovante'
import { novoId } from '../src/main/servicos/base'
import { bancoConfigurado, lojaPadrao } from './ajuda'

const EMPRESA = { fantasia: 'Sorvetes Saint Luiger', razao: 'OLIMPIO E PONTE DISTRIBUIDORA LTDA', cnpj: '57.833.869/0001-34' }

function ambiente() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const prod = criarProdutos(db, auth, relogio.agora)
  const caixa = criarCaixa(db, auth, relogio.agora)
  const est = criarEstoque(db, auth, relogio.agora)
  const impressoes: { html: string; nome: string | null }[] = []
  const impressora: Impressora = { listar: async () => ['EPSON TM-T20'], imprimir: async (html, nome) => { impressoes.push({ html, nome }) } }
  const fech = criarFechamentos(db, auth, relogio.agora, impressora)
  const admin = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const login = (id: string, pin: string): string => { const l = auth.entrar(id, pin); if (!l.ok) throw new Error('login'); return l.sessao.token }
  const adm = login(admin.id, '482915')
  const p = prod.salvar(adm, { nome: 'Picolé', categoriaId: null, unidade: 'UN', precoCentavos: 1000, custoCentavos: 400, fornecedor: '', ativo: true, codigos: [] })
  if (!p.ok) throw new Error('produto')
  est.movimentar(adm, { produtoId: p.id, tipo: 'entrada', qtdMilli: 500_000, motivo: '' })
  const operador = (codigo: number, nome: string, perfil = 'operador'): string => {
    const id = novoId(); const t = relogio.agora().toISOString()
    db.prepare('INSERT INTO usuarios (id, codigo, nome, perfil_id, loja_id, pin_hash, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?)').run(id, codigo, nome, perfil, lojaPadrao(db), hashPin('2468'), t, t)
    return login(id, '2468')
  }
  const relogin = (nome: string): string => login((db.prepare('SELECT id FROM usuarios WHERE nome = ?').get(nome) as { id: string }).id, '2468')
  const vender = (token: string, qtd: number, forma: 'dinheiro' | 'pix' = 'dinheiro') =>
    caixa.registrarVenda(token, { id: novoId(), itens: [{ produtoId: p.id, qtdMilli: qtd * 1000 }], pagamentos: [{ forma, valorCentavos: qtd * 1000 }] })
  return { db, relogio, auth, caixa, fech, adm, operador, relogin, vender, impressoes, loja: lojaPadrao(db) }
}

describe('intervalos de período', () => {
  it('semana vai de segunda a domingo e mês do dia 1 ao último', () => {
    expect(ymd(intervalo('semana', '2026-12-16').de)).toBe('2026-12-14')
    expect(ymd(intervalo('semana', '2026-12-16').ate)).toBe('2026-12-20')
    expect(ymd(intervalo('semana', '2026-12-20').de)).toBe('2026-12-14')
    expect(ymd(intervalo('semana', '2026-12-21').de)).toBe('2026-12-21')
    expect(ymd(intervalo('mes', '2026-02-10').ate)).toBe('2026-02-28')
    expect(ymd(intervalo('mes', '2028-02-10').ate)).toBe('2028-02-29')
    expect(ymd(intervalo('dia', '2026-12-16').de)).toBe('2026-12-16')
  })
  it('recusa datas inválidas', () => {
    expect(() => intervalo('dia', '2026-02-31')).toThrow(/inválida/)
    expect(() => intervalo('dia', 'ontem')).toThrow(/inválida/)
  })
})

describe('relatório de fechamento', () => {
  it('soma vendas, formas, funcionários, descontos, cancelamentos e movimentos do dia', () => {
    const a = ambiente()
    const ana = a.operador(10, 'Ana'); const bia = a.operador(11, 'Bia')
    a.caixa.abrir(ana, 5000)
    a.vender(ana, 2); a.vender(ana, 3, 'pix')
    const v = a.vender(ana, 1)
    a.caixa.cancelarVenda(a.adm, { vendaId: v.id, motivo: 'engano' })
    a.caixa.movimento(a.adm, { tipo: 'sangria', valorCentavos: 1000, motivo: 'cofre' })
    const dia = ymd(a.relogio.agora())
    const r = relatorioPeriodo(a.db, a.loja, 'dia', dia, a.relogio.agora)
    expect(r.vendas).toBe(2)
    expect(r.totalCentavos).toBe(5000)
    expect(r.ticketMedioCentavos).toBe(2500)
    expect(r.canceladas).toBe(1)
    expect(r.canceladasCentavos).toBe(1000)
    expect(r.porForma).toEqual({ dinheiro: 2000, pix: 3000 })
    expect(r.porOperador).toEqual([{ usuarioId: expect.any(String), nome: 'Ana', vendas: 2, totalCentavos: 5000 }])
    expect(r.sangriaCentavos).toBe(1000)
    expect(r.caixas).toHaveLength(1)
    void bia
  })

  it('ranking de funcionários vem do maior para o menor', () => {
    const a = ambiente()
    const ana = a.operador(10, 'Ana'); const bia = a.operador(11, 'Bia')
    a.caixa.abrir(ana, 0); a.vender(ana, 1)
    a.vender(bia, 5)
    const r = relatorioPeriodo(a.db, a.loja, 'dia', ymd(a.relogio.agora()), a.relogio.agora)
    expect(r.porOperador.map((o) => o.nome)).toEqual(['Bia', 'Ana'])
  })

  it('semana e mês pegam vendas de dias diferentes e agrupam por dia; outro dia não entra', () => {
    const a = ambiente()
    const ana = a.operador(10, 'Ana')
    a.caixa.abrir(ana, 0)
    a.vender(ana, 1)
    a.relogio.avancar(24 * 3600 * 1000)
    a.vender(a.relogin('Ana'), 2)
    const hoje = ymd(a.relogio.agora())
    expect(relatorioPeriodo(a.db, a.loja, 'dia', hoje, a.relogio.agora).totalCentavos).toBe(2000)
    const sem = relatorioPeriodo(a.db, a.loja, 'semana', hoje, a.relogio.agora)
    expect(sem.totalCentavos).toBe(3000)
    expect(sem.porDia).toHaveLength(2)
    expect(relatorioPeriodo(a.db, a.loja, 'mes', hoje, a.relogio.agora).totalCentavos).toBe(3000)
    expect(relatorioPeriodo(a.db, a.loja, 'mes', '2026-01-15', a.relogio.agora).vendas).toBe(0)
  })

  it('só quem tem permissão de ver fechamentos acessa', () => {
    const a = ambiente()
    const op = a.operador(10, 'Ana')
    expect(() => a.fech.relatorio(op, 'dia', '2026-12-14')).toThrow(/permissão/)
    expect(a.fech.relatorio(a.adm, 'dia', '2026-12-14').vendas).toBe(0)
  })
})

describe('impressão', () => {
  it('manda o cupom do fechamento para a impressora escolhida e audita', async () => {
    const a = ambiente()
    const ana = a.operador(10, 'Ana')
    a.caixa.abrir(ana, 0); a.vender(ana, 2)
    a.fech.definir(a.adm, 'EPSON TM-T20')
    await a.fech.imprimirFechamento(a.adm, 'dia', ymd(a.relogio.agora()))
    expect(a.impressoes).toHaveLength(1)
    expect(a.impressoes[0].nome).toBe('EPSON TM-T20')
    expect(a.impressoes[0].html).toContain('FECHAMENTO DO DIA')
    expect(a.impressoes[0].html).toContain('R$ 20,00')
    expect((await a.fech.impressoras(a.adm)).atual).toBe('EPSON TM-T20')
    expect((a.db.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE acao = 'IMPRESSAO_FECHAMENTO'").get() as { n: number }).n).toBe(1)
  })

  it('imprime o comprovante do caixa (abertura e, se fechado, fechamento)', async () => {
    const a = ambiente()
    const ana = a.operador(10, 'Ana')
    const c = a.caixa.abrir(ana, 5000)
    await a.fech.imprimirCaixa(ana, c.numero)
    expect(a.impressoes[0].html).toContain('ABERTURA DE CAIXA')
    expect(a.impressoes[0].html).toContain('10000001')
    a.vender(ana, 1)
    a.caixa.fechar(ana, 6000)
    await a.fech.imprimirCaixa(ana, c.numero)
    expect(a.impressoes[1].html).toContain('FECHAMENTO DE CAIXA')
    expect(a.impressoes[1].html).toContain('bateu')
    await expect(a.fech.imprimirCaixa(ana, 99999999)).rejects.toThrow(/não encontrado/)
  })

  it('falha da impressora vira mensagem clara, sem expor detalhes internos', async () => {
    const a = ambiente()
    const quebrada = criarFechamentos(a.db, criarAuth(a.db, a.relogio.agora), a.relogio.agora, { listar: async () => [], imprimir: async () => { throw new Error('ENOENT spool \\\\.\\USB001') } })
    await expect(quebrada.imprimirFechamento(a.adm, 'dia', '2026-12-14')).rejects.toThrow(/ligada, com papel/)
    await expect(quebrada.imprimirFechamento(a.adm, 'dia', '2026-12-14')).rejects.not.toThrow(/USB001/)
  })
})

describe('layout do cupom', () => {
  it('nenhuma linha passa da largura do papel e o texto é escapado no HTML', () => {
    const a = ambiente()
    const r = relatorioPeriodo(a.db, a.loja, 'semana', '2026-12-14', a.relogio.agora)
    r.porOperador.push({ usuarioId: 'x', nome: 'Maria Fernanda de Albuquerque Santos Silva', vendas: 1, totalCentavos: 123456 })
    r.porForma = { dinheiro: 1, cartao_credito: 99999999 }
    for (const l of [...linhasRelatorio(r, EMPRESA), ...linhasCaixa({ numero: 1, terminal: 1, operadorCodigo: 1, operador: 'Maria Fernanda de Albuquerque', abertaEm: '2026-12-14T12:00:00.000Z', inicialCentavos: 5000 }, EMPRESA)]) {
      expect(l.length).toBeLessThanOrEqual(COLUNAS)
    }
    expect(htmlCupom(['<script>alert(1)</script> & "x"'])).not.toContain('<script>')
    expect(linha('A', 'B')).toHaveLength(COLUNAS)
    expect(linha('x'.repeat(60), 'R$ 1,00')).toHaveLength(COLUNAS)
  })
})
