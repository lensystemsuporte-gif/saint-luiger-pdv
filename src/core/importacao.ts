import { lerReais } from './dinheiro'

/** Lê CSV do Excel/Google Planilhas: separador ; ou , (detectado), aspas, BOM e quebra de linha do Windows. */
export function lerCsv(texto: string): string[][] {
  const t = texto.replace(/^﻿/, '')
  const primeira = t.split(/\r?\n/, 1)[0] ?? ''
  const sep = (primeira.match(/;/g)?.length ?? 0) >= (primeira.match(/,/g)?.length ?? 0) && primeira.includes(';') ? ';' : primeira.includes('\t') ? '\t' : ','
  const linhas: string[][] = []
  let campo = ''
  let linha: string[] = []
  let aspas = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (aspas) {
      if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++ } else aspas = false } else campo += c
    } else if (c === '"') aspas = true
    else if (c === sep) { linha.push(campo); campo = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      linha.push(campo); campo = ''
      if (linha.some((x) => x.trim() !== '')) linhas.push(linha)
      linha = []
    } else campo += c
  }
  linha.push(campo)
  if (linha.some((x) => x.trim() !== '')) linhas.push(linha)
  return linhas.map((l) => l.map((x) => x.trim()))
}

const norm = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const COLUNAS: Record<string, string[]> = {
  nome: ['nome', 'produto', 'descricao', 'nome do produto'],
  codigos: ['codigo', 'codigos', 'codigo de barras', 'codigos de barras', 'ean', 'barras'],
  categoria: ['categoria', 'grupo', 'linha'],
  unidade: ['unidade', 'un', 'und'],
  preco: ['preco', 'preco de venda', 'preco venda', 'venda', 'valor'],
  custo: ['custo', 'preco de custo', 'preco custo', 'compra'],
  fornecedor: ['fornecedor', 'marca'],
}

export interface LinhaPlanilha {
  linha: number
  nome: string
  codigos: string[]
  categoria: string
  unidade: 'UN' | 'KG'
  precoCentavos: number | null
  custoCentavos: number | null
  fornecedor: string
  erro?: string
}

export interface PlanilhaLida { linhas: LinhaPlanilha[]; erroGeral?: string }

/** Transforma o texto do CSV em linhas de produto. Só confere o formato; as regras de negócio ficam no serviço. */
export function interpretarPlanilha(texto: string): PlanilhaLida {
  const tabela = lerCsv(texto)
  if (tabela.length < 2) return { linhas: [], erroGeral: 'A planilha está vazia. A primeira linha deve ter os títulos das colunas (Nome, Código, Categoria, Preço…).' }
  const cab = tabela[0].map(norm)
  const idx: Record<string, number> = {}
  for (const [campo, nomes] of Object.entries(COLUNAS)) idx[campo] = cab.findIndex((c) => nomes.includes(c))
  if (idx.nome < 0) return { linhas: [], erroGeral: 'Não achei a coluna "Nome" na primeira linha da planilha.' }
  if (idx.preco < 0) return { linhas: [], erroGeral: 'Não achei a coluna "Preço" na primeira linha da planilha.' }
  const pega = (l: string[], campo: string): string => (idx[campo] >= 0 ? (l[idx[campo]] ?? '') : '')

  const linhas = tabela.slice(1).map((l, i): LinhaPlanilha => {
    const preco = pega(l, 'preco')
    const custo = pega(l, 'custo')
    const un = norm(pega(l, 'unidade'))
    const r: LinhaPlanilha = {
      linha: i + 2,
      nome: pega(l, 'nome'),
      codigos: pega(l, 'codigos').split(/[|/\s;]+/).map((c) => c.trim()).filter(Boolean),
      categoria: pega(l, 'categoria'),
      unidade: /^(kg|quilo|quilos|kilo|peso)$/.test(un) ? 'KG' : 'UN',
      precoCentavos: lerReais(preco),
      custoCentavos: lerReais(custo), // vazio = não informado (mantém o custo atual)
      fornecedor: pega(l, 'fornecedor'),
    }
    if (!r.nome) r.erro = 'Sem nome.'
    else if (r.precoCentavos === null) r.erro = `Preço inválido: "${preco}".`
    else if (custo !== '' && r.custoCentavos === null) r.erro = `Custo inválido: "${custo}".`
    return r
  })
  return { linhas }
}

export const MODELO_CSV = 'Nome;Código de barras;Categoria;Unidade;Preço;Custo;Fornecedor\r\nPicolé de Morango;7891234567890;Picolés de Fruta;UN;1,99;0,80;Fábrica Exemplo\r\n'
