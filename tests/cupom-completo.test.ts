import { describe, expect, it } from 'vitest'
import { linhasRelatorio } from '../src/core/comprovante'
import type { RelatorioPeriodo } from '../src/shared/ipc'

const r: RelatorioPeriodo = {
  tipo: 'dia', de: '2026-12-17', ate: '2026-12-17', lojaNome: 'Praia Grande · Centro', geradoEm: '2026-12-17T21:29:00Z', vendas: 3, canceladas: 0, canceladasCentavos: 0,
  brutoCentavos: 8354, descontosCentavos: 0, totalCentavos: 8354, ticketMedioCentavos: 2785, porForma: { dinheiro: 3600, pix: 4754 }, porOperador: [{ usuarioId: 'a', nome: 'Yasmin', vendas: 3, totalCentavos: 8354 }],
  porDia: [], sangriaCentavos: 500, suprimentoCentavos: 0, despesaCentavos: 0,
  caixas: [{ numero: 1, operador: 'Yasmin', abertaEm: '2026-12-17T12:00:00Z', fechadaEm: '2026-12-17T21:00:00Z', inicialCentavos: 8235, esperadoCentavos: 11335, contadoCentavos: 11335, diferencaCentavos: 0 }],
  diferencaTotalCentavos: 0, inicialCentavos: 8235,
  produtos: [{ nome: 'POTE DELIKAT 1,5L', unidade: 'UN', qtdMilli: 1000, totalCentavos: 3600 }, { nome: 'MORANGO TRUFADO 1,5L', unidade: 'UN', qtdMilli: 1000, totalCentavos: 2999 }],
  categorias: [{ nome: 'Sorvetes', qtdMilli: 3000, totalCentavos: 8354 }],
}
describe('cupom do fechamento completo', () => {
  it('traz gaveta, categorias e produtos vendidos, sem passar de 40 colunas', () => {
    const L = linhasRelatorio(r, { fantasia: 'Sorvetes Saint Luiger', razao: '', cnpj: '57.833.869/0001-34' }, { produtos: true })
    const t = L.join('\n')
    expect(t).toContain('PRODUTOS VENDIDOS'); expect(t).toContain('POTE DELIKAT'); expect(t).toContain('TOTAL POR CATEGORIA'); expect(t).toContain('TOTAL NA GAVETA')
    expect(t).toContain('R$ 113,35')
    expect(Math.max(...L.map((x) => x.length))).toBeLessThanOrEqual(40)
  })
})
