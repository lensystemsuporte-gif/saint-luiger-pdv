import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarCaixa } from '../src/main/servicos/caixa'
import { criarEstoque } from '../src/main/servicos/estoque'
import { criarFechamentos, intervalo, relatorioPeriodo, ymd, type Impressora } from '../src/main/servicos/fechamentos'
import { criarProdutos } from '../src/main/servicos/produtos'
import { hashPin } from '../src/core/pin'
import { COLUNAS, COLUNAS_58, htmlCupom, linha, linhasCaixa, linhasRelatorio } from '../src/core/comprovante'
import { novoId } from '../src/main/servicos/base'
import { bancoConfigurado, lojaPadrao } from './ajuda'

const EMPRESA = { fantasia: 'Sorvetes Saint Luiger', razao: 'OLIMPIO E PONTE DISTRIBUIDORA LTDA', cnpj: '57.833.869/0001-34' }

function ambiente() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const prod = criarProdutos(db, auth, relogio.agora)
  const caixa = criarCaixa(db, auth, relogio.agora)
  const est = criarEstoque(db, auth, relogio.agora)
  const impressoes: { html: string; nome: string | null; mm?: number; extra?: { linhas: string[]; direta: boolean; titulo: string } }[] = []
  const impressora: Impressora = { listar: async () => ['EPSON TM-T20'], imprimir: async (html, nome, mm, extra) => { impressoes.push({ html, nome, mm, extra }) } }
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
    expect(a.impressoes[0].mm).toBe(80)
    // Resumo vem antes; lista de produtos só quando pedir
    const h = a.impressoes[0].html
    expect(h.indexOf('TOTAL NA GAVETA')).toBeLessThan(h.indexOf('POR FUNCIONÁRIO'))
    expect(h).not.toContain('PRODUTOS VENDIDOS')
    a.fech.definirProdutos(a.adm, true)
    expect((await a.fech.impressoras(a.adm)).produtos).toBe(true)
    await a.fech.imprimirFechamento(a.adm, 'dia', ymd(a.relogio.agora()))
    expect(a.impressoes[1].html).toContain('PRODUTOS VENDIDOS')
  })

  it('bobina de 58 mm: texto mais estreito, página de 58 mm, e volta ao normal depois', async () => {
    const a = ambiente()
    const ana = a.operador(10, 'Ana')
    a.caixa.abrir(ana, 0); a.vender(ana, 2)
    expect((await a.fech.impressoras(a.adm)).bobina).toBe(80)
    a.fech.definirBobina(a.adm, 58)
    expect((await a.fech.impressoras(a.adm)).bobina).toBe(58)
    await a.fech.imprimirFechamento(a.adm, 'dia', ymd(a.relogio.agora()))
    const pre = a.impressoes[0].html.split('<pre>')[1].split('</pre>')[0]
    for (const l of pre.split('\n')) expect(l.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').length).toBeLessThanOrEqual(COLUNAS_58)
    expect(a.impressoes[0].html).toContain('width: 48mm')
    expect(a.impressoes[0].mm).toBe(58)
    expect(linha('A', 'B')).toHaveLength(COLUNAS)
    expect(() => a.fech.definirBobina(a.adm, 70)).toThrow()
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
    expect(a.impressoes[1].html).toContain('DINHEIRO NA GAVETA')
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

describe('conferência, abertura e sangria', () => {
  it('conferir diz só se bateu, registra cada contagem e não fecha o caixa', () => {
    const a = ambiente()
    const ana = a.operador(10, 'Ana', 'gerente')
    a.caixa.abrir(ana, 5000); a.vender(ana, 2) // gaveta esperada: 50 + 20 = R$ 70,00
    expect(a.caixa.conferir(ana, 6500)).toEqual({ bateu: false })
    expect(a.caixa.atual(ana)).not.toBeNull()
    expect(a.caixa.conferir(ana, 7000)).toEqual({ bateu: true })
    const n = (a.db.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE acao = 'CAIXA_CONTAGEM'").get() as { n: number }).n
    expect(n).toBe(2)
    expect(a.caixa.fechar(ana, 6500).diferencaCentavos).toBe(-500) // fechar mesmo assim continua possível
  })

  it('sangria devolve o id e imprime comprovante com valor, motivo e assinatura', async () => {
    const a = ambiente()
    const ana = a.operador(10, 'Ana', 'gerente')
    a.caixa.abrir(ana, 5000); a.vender(ana, 5)
    const id = a.caixa.movimento(ana, { tipo: 'sangria', valorCentavos: 4000, motivo: 'Levar ao cofre' })
    expect(typeof id).toBe('string')
    await a.fech.imprimirMovimento(ana, id)
    const h = a.impressoes[0].html
    expect(h).toContain('SANGRIA'); expect(h).toContain('R$ 40,00'); expect(h).toContain('Levar ao cofre'); expect(h).toContain('Assinatura')
    await expect(a.fech.imprimirMovimento(ana, 'nao-existe')).rejects.toThrow()
  })
})

describe('desfazer fechamento', () => {
  it('reabre o último caixa com motivo, guarda o fechamento errado na auditoria e permite fechar de novo', () => {
    const a = ambiente()
    const ana = a.operador(10, 'Ana', 'gerente')
    a.caixa.abrir(ana, 5000); a.vender(ana, 2)
    const n = a.caixa.fechar(ana, 100).numero // digitou errado
    expect(() => a.caixa.reabrir(a.adm, n, '')).toThrow(/motivo/)
    a.caixa.reabrir(a.adm, n, 'digitei o valor errado')
    expect(a.caixa.atual(ana)?.numero).toBe(n)
    expect((a.db.prepare("SELECT COUNT(*) AS n FROM vendas").get() as { n: number }).n).toBe(1)
    const aud = a.db.prepare("SELECT detalhe FROM auditoria WHERE acao = 'CAIXA_REABERTO'").get() as { detalhe: string }
    expect(aud.detalhe).toContain('contado 100')
    expect(() => a.caixa.reabrir(a.adm, n, 'de novo')).toThrow(/aberto/)
    expect(a.caixa.fechar(ana, 7000).diferencaCentavos).toBe(0)
  })

  it('operador sem permissão precisa do PIN do gerente; caixa antigo também reabre', () => {
    const a = ambiente()
    const bia = a.operador(11, 'Bia')
    a.caixa.abrir(a.adm, 0); const n1 = a.caixa.fechar(a.adm, 0).numero
    a.caixa.abrir(a.adm, 0); a.caixa.fechar(a.adm, 0)
    expect(() => a.caixa.reabrir(bia, n1 + 1, 'errei')).toThrow()
    a.caixa.reabrir(a.adm, n1, 'antigo')
    expect(a.caixa.atual(a.adm)?.numero).toBe(n1)
    expect(a.caixa.fechar(a.adm, 0).numero).toBe(n1)
  })
})

describe('modo de impressão', () => {
  it('térmica escolhida usa o modo direto; sem impressora no modo direto pede para escolher', async () => {
    const a = ambiente()
    a.caixa.abrir(a.adm, 0)
    expect((await a.fech.impressoras(a.adm)).modo).toBe('windows')
    a.fech.definir(a.adm, 'EPSON TM-T20')
    expect((await a.fech.impressoras(a.adm)).modo).toBe('direta')
    await a.fech.imprimirCaixa(a.adm, 10000001)
    expect(a.impressoes[0].extra?.direta).toBe(true)
    expect(a.impressoes[0].extra?.linhas.join('\n')).toContain('ABERTURA DE CAIXA')
    a.fech.definirModo(a.adm, 'windows')
    await a.fech.imprimirCaixa(a.adm, 10000001)
    expect(a.impressoes[1].extra?.direta).toBe(false)
    a.fech.definirModo(a.adm, 'direta'); a.fech.definir(a.adm, null)
    await expect(a.fech.imprimirCaixa(a.adm, 10000001)).rejects.toThrow(/Escolha a impressora/)
  })
})
