import { describe, expect, it } from 'vitest'
import { interpretarPlanilha, lerCsv } from '../src/core/importacao'
import { criarAuth } from '../src/main/servicos/auth'
import { criarProdutos } from '../src/main/servicos/produtos'
import { bancoConfigurado } from './ajuda'

describe('leitura de CSV', () => {
  it('detecta ; e , e entende aspas, BOM e CRLF', () => {
    expect(lerCsv('﻿a;b\r\n"x;y";"he said ""oi"""\r\n')).toEqual([['a', 'b'], ['x;y', 'he said "oi"']])
    expect(lerCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']])
  })
  it('acha colunas por título com acento e variações', () => {
    const r = interpretarPlanilha('Produto;Código de Barras;Preço de Venda;Preço de Custo;Unidade\nSorvete 1L;789123;12,50;7;kg\n;1;1;;\nX;2;abc;;')
    expect(r.linhas[0]).toMatchObject({ nome: 'Sorvete 1L', codigos: ['789123'], precoCentavos: 1250, custoCentavos: 700, unidade: 'KG' })
    expect(r.linhas[1].erro).toMatch(/Sem nome/)
    expect(r.linhas[2].erro).toMatch(/Preço inválido/)
  })
  it('sem coluna Nome ou Preço dá erro geral', () => {
    expect(interpretarPlanilha('a;b\n1;2').erroGeral).toMatch(/Nome/)
    expect(interpretarPlanilha('Nome;x\n1;2').erroGeral).toMatch(/Preço/)
  })
})

describe('importação de produtos', () => {
  function amb() {
    const { db, relogio } = bancoConfigurado()
    const auth = criarAuth(db, relogio.agora)
    const prod = criarProdutos(db, auth, relogio.agora)
    const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
    const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
    return { prod, token: l.sessao.token, db }
  }
  const CSV = 'Nome;Código;Categoria;Preço;Custo\nPicolé A;7891110;Picolés de Fruta;1,99;0,80\nPicolé B;7891111;Linha Nova;3,49;1\nRuim;7891112;;xx;\nRepetido;7891110;;2;\n'

  it('simular não grava; aplicar cria, cria categoria nova e pula linhas ruins', () => {
    const { prod, token } = amb()
    const sim = prod.importar(token, CSV, false)
    expect(sim).toMatchObject({ aplicado: false, criar: 2, erros: 2, categoriasNovas: ['Linha Nova'] })
    expect(prod.listar(token, { incluirInativos: true })).toHaveLength(0)
    const r = prod.importar(token, CSV, true)
    expect(r.aplicado).toBe(true)
    const lista = prod.listar(token, {})
    expect(lista.map((p) => p.nome)).toEqual(['Picolé A', 'Picolé B'])
    expect(lista[1].categoriaNome).toBe('Linha Nova')
    expect(lista[0].precoCentavos).toBe(199)
  })

  it('segunda importação atualiza pelo código de barras e registra histórico de preço', () => {
    const { prod, token, db } = amb()
    prod.importar(token, CSV, true)
    const r = prod.importar(token, 'Nome;Código;Preço\nPicolé A NOVO;7891110;2,50\nPicolé B;7891111;3,49', true)
    expect(r).toMatchObject({ atualizar: 1, iguais: 1, criar: 0 })
    const a = prod.porCodigo(token, '7891110')
    expect(a?.nome).toBe('Picolé A NOVO')
    expect(a?.precoCentavos).toBe(250)
    expect((db.prepare('SELECT COUNT(*) AS n FROM produto_precos_historico').get() as { n: number }).n).toBe(3)
    expect(prod.listar(token, {})).toHaveLength(2)
  })

  it('quem não pode editar produtos não importa', () => {
    const { prod } = amb()
    expect(() => prod.importar('token-falso', CSV, false)).toThrow()
  })
})
