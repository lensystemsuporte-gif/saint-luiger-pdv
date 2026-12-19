import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarProdutos, normalizar, semearCategorias } from '../src/main/servicos/produtos'
import { novoId } from '../src/main/servicos/base'
import { hashPin } from '../src/core/pin'
import { bancoConfigurado, lojaPadrao } from './ajuda'
import type { ProdutoDados } from '../src/shared/ipc'

function ambiente() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const prod = criarProdutos(db, auth, relogio.agora)
  const admin = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const entrar = (id: string, pin: string): string => {
    const r = auth.entrar(id, pin)
    if (!r.ok) throw new Error('login falhou')
    return r.sessao.token
  }
  const criarUsuario = (codigo: number, perfil: string, pin: string): string => {
    const id = novoId()
    const t = relogio.agora().toISOString()
    db.prepare(`INSERT INTO usuarios (id, codigo, nome, perfil_id, loja_id, pin_hash, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?)`)
      .run(id, codigo, 'Func ' + codigo, perfil, lojaPadrao(db), hashPin(pin), t, t)
    return id
  }
  const adm = entrar(admin.id, '482915')
  return { db, relogio, prod, adm, entrar, criarUsuario }
}
const base = (o: Partial<ProdutoDados> = {}): ProdutoDados => ({
  nome: 'Picolé Limão', categoriaId: null, unidade: 'UN', precoCentavos: 199, custoCentavos: 90, fornecedor: '', ativo: true, codigos: [], ...o,
})
const idDe = (r: { ok: boolean; id?: string }): string => {
  if (!r.ok || !r.id) throw new Error('esperava ok: ' + JSON.stringify(r))
  return r.id
}

describe('categorias', () => {
  it('as 4 linhas das plaquinhas nascem com o preço padrão, uma única vez', () => {
    const { db, relogio, prod, adm } = ambiente()
    const cats = prod.listarCategorias(adm)
    expect(cats.map((c) => [c.nome, c.precoPadraoCentavos])).toEqual([
      ['Gigaton', 1000], ['Picolés Extrusados', 950], ['Picolés de Fruta', 199], ['Picolés ao Leite', 349],
    ])
    semearCategorias(db, relogio.agora)
    expect(prod.listarCategorias(adm)).toHaveLength(4)
  })
  it('não aceita nome repetido nem excluir categoria com produto', () => {
    const { prod, adm } = ambiente()
    const [fruta] = prod.listarCategorias(adm).filter((c) => c.nome === 'Picolés de Fruta')
    expect(prod.salvarCategoria(adm, { nome: 'picolés de fruta', precoPadraoCentavos: null }).ok).toBe(false)
    prod.salvar(adm, base({ categoriaId: fruta.id }))
    expect(() => prod.excluirCategoria(adm, fruta.id)).toThrow(/produto/)
  })
})

describe('produtos', () => {
  it('cria, lista e acha por código de barras (o bipe do caixa)', () => {
    const { prod, adm } = ambiente()
    const id = idDe(prod.salvar(adm, base({ codigos: ['7891995000101', '123456'] })))
    expect(prod.porCodigo(adm, '7891995000101')?.id).toBe(id)
    expect(prod.porCodigo(adm, '123456')?.nome).toBe('Picolé Limão')
    expect(prod.porCodigo(adm, '999999')).toBeNull()
    expect(prod.porCodigo(adm, 'abc')).toBeNull()
  })
  it('busca sem acento e por parte do código', () => {
    const { prod, adm } = ambiente()
    prod.salvar(adm, base({ nome: 'Açaí no peso', unidade: 'KG', precoCentavos: 5990, custoCentavos: 3000, codigos: ['2000000000017'] }))
    prod.salvar(adm, base())
    expect(prod.listar(adm, { busca: 'acai' }).map((p) => p.nome)).toEqual(['Açaí no peso'])
    expect(prod.listar(adm, { busca: '00000017' })).toHaveLength(1)
    expect(prod.listar(adm, {})).toHaveLength(2)
    expect(normalizar('  AÇAÍ ')).toBe('acai')
  })
  it('um código de barras nunca pertence a dois produtos', () => {
    const { prod, adm } = ambiente()
    prod.salvar(adm, base({ codigos: ['111111'] }))
    const r = prod.salvar(adm, base({ nome: 'Outro', codigos: ['111111'] }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.erros.codigos).toMatch(/Picolé Limão/)
  })
  it('valida nome, preço, custo e código', () => {
    const { prod, adm } = ambiente()
    const r = prod.salvar(adm, base({ nome: ' ', precoCentavos: -1, codigos: ['12ab'] }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(Object.keys(r.erros).sort()).toEqual(['codigos', 'nome', 'preco'])
    const c = prod.salvar(adm, base({ custoCentavos: 500 }))
    expect(c.ok).toBe(false)
  })
  it('alterar preço grava histórico e auditoria; editar sem mudar preço não', () => {
    const { db, prod, adm } = ambiente()
    const id = idDe(prod.salvar(adm, base()))
    prod.salvar(adm, { ...base(), id, nome: 'Picolé Limão 2' })
    prod.salvar(adm, { ...base(), id, precoCentavos: 249 })
    const h = db.prepare('SELECT preco_antigo_centavos a, preco_novo_centavos n FROM produto_precos_historico WHERE produto_id=? ORDER BY data, rowid').all(id) as { a: number | null; n: number }[]
    expect(h.map((x) => [x.a, x.n])).toEqual([[null, 199], [199, 249]])
    expect((db.prepare("SELECT COUNT(*) n FROM auditoria WHERE acao='PRECO_ALTERADO'").get() as { n: number }).n).toBe(1)
    expect((db.prepare('SELECT versao v FROM produtos WHERE id=?').get(id) as { v: number }).v).toBe(3)
  })
  it('exclusão é lógica e libera o código de barras', () => {
    const { db, prod, adm } = ambiente()
    const id = idDe(prod.salvar(adm, base({ codigos: ['111111'] })))
    prod.excluir(adm, id)
    expect(prod.listar(adm, { incluirInativos: true })).toHaveLength(0)
    expect((db.prepare("SELECT COUNT(*) n FROM produtos WHERE nome <> 'Item avulso'").get() as { n: number }).n).toBe(1)
    expect(prod.salvar(adm, base({ nome: 'Novo', codigos: ['111111'] })).ok).toBe(true)
  })
  it('produto inativo some do caixa mas continua na lista de cadastro', () => {
    const { prod, adm } = ambiente()
    prod.salvar(adm, base({ ativo: false, codigos: ['111111'] }))
    expect(prod.porCodigo(adm, '111111')).toBeNull()
    expect(prod.listar(adm, {})).toHaveLength(0)
    expect(prod.listar(adm, { incluirInativos: true })).toHaveLength(1)
  })
})

describe('permissões de produtos', () => {
  it('estoquista consulta mas não cadastra (operador de caixa agora cadastra)', () => {
    const { prod, adm, entrar, criarUsuario } = ambiente()
    prod.salvar(adm, base({ codigos: ['111111'] }))
    const caixa = entrar(criarUsuario(2, 'estoquista', '2468'), '2468')
    expect(prod.listar(caixa, {})).toHaveLength(1)
    expect(prod.porCodigo(caixa, '111111')).not.toBeNull()
    expect(() => prod.salvar(caixa, base({ nome: 'X' }))).toThrow(/permissão/)
    expect(() => prod.excluir(caixa, 'x')).toThrow(/permissão/)
  })
  it('gerente edita mas sem a permissão de preço não muda o preço', () => {
    const { db, prod, adm, entrar, criarUsuario } = ambiente()
    const id = idDe(prod.salvar(adm, base()))
    const u = criarUsuario(3, 'gerente', '135790')
    db.prepare("INSERT OR REPLACE INTO usuario_permissoes (usuario_id, permissao, concedida) VALUES (?, 'produtos.preco', 0)").run(u)
    const ger = entrar(u, '135790')
    expect(prod.salvar(ger, { ...base(), id, nome: 'Renomeado' }).ok).toBe(true)
    expect(() => prod.salvar(ger, { ...base(), id, precoCentavos: 999 })).toThrow(/preço/)
  })
  it('sem sessão válida nada funciona', () => {
    const { prod } = ambiente()
    expect(() => prod.listar('token-falso', {})).toThrow(/Sessão/)
  })
})
