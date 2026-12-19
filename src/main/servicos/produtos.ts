import { ID_AVULSO } from '../../shared/ids'
import type { Banco } from '../db/banco'
import { transacao } from '../db/banco'
import { interpretarPlanilha } from '../../core/importacao'
import type { CategoriaLinha, LinhaImportacao, ResultadoImportacao, FiltroProdutos, ProdutoDados, ProdutoLinha, ResultadoSalvar } from '../../shared/ipc'
import type { Auth } from './auth'
import { auditar, ErroNegocio, lerConfig, gravarConfig, novoId, type Relogio } from './base'
import { diaLocal } from './promocoes'

/** Linhas de preço das plaquinhas da loja. O preço padrão já vem preenchido ao criar um produto da categoria. */
export const CATEGORIAS_PADRAO: { nome: string; preco: number }[] = [
  { nome: 'Gigaton', preco: 1000 },
  { nome: 'Picolés Extrusados', preco: 950 },
  { nome: 'Picolés de Fruta', preco: 199 },
  { nome: 'Picolés ao Leite', preco: 349 },
]

/** Cria as categorias iniciais uma única vez (se o dono apagar, não voltam). */
export function semearCategorias(db: Banco, agora: Relogio): void {
  if (lerConfig(db, 'categorias_semeadas')) return
  const t = agora().toISOString()
  transacao(db, () => {
    const ins = db.prepare(
      'INSERT INTO categorias (id, nome, preco_padrao_centavos, ordem, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?)',
    )
    CATEGORIAS_PADRAO.forEach((c, i) => ins.run(novoId(), c.nome, c.preco, i, t, t))
    gravarConfig(db, 'categorias_semeadas', '1', agora)
  })
}

/** Para buscar sem se importar com acento ou maiúscula: "acai" acha "Açaí". */
export const normalizar = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

const CODIGO_OK = /^\d{3,14}$/
const inteiroOk = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 99_999_999

interface Linha {
  id: string
  nome: string
  categoria_id: string | null
  categoria_nome: string | null
  unidade: 'UN' | 'KG'
  preco_centavos: number
  custo_centavos: number
  fornecedor: string
  ativo: number
  foto: string | null
  plu: number | null
  atualizado_em: string
  versao: number
}

export function criarProdutos(db: Banco, auth: Auth, agora: Relogio) {
  const hoje = (): string => agora().toISOString()

  function carregar(onde = '', ...args: string[]): ProdutoLinha[] {
    const linhas = db
      .prepare(
        `SELECT p.id, p.nome, p.categoria_id, c.nome AS categoria_nome, p.unidade, p.preco_centavos, p.custo_centavos,
                p.fornecedor, p.foto, p.plu, p.ativo, p.atualizado_em, p.versao
           FROM produtos p LEFT JOIN categorias c ON c.id = p.categoria_id
          WHERE p.excluido_em IS NULL ${onde}`,
      )
      .all(...args) as unknown as Linha[]
    const codigos = new Map<string, string[]>()
    for (const r of db.prepare('SELECT produto_id, codigo FROM produto_codigos_barras ORDER BY criado_em, codigo').all() as { produto_id: string; codigo: string }[]) {
      codigos.set(r.produto_id, [...(codigos.get(r.produto_id) ?? []), r.codigo])
    }
    const lojaId = lerConfig(db, 'terminal_loja_id') ?? ''
    const hojeDia = diaLocal(agora())
    const saldos = new Map<string, number>()
    for (const r of db.prepare('SELECT produto_id, SUM(qtd_milli) AS s FROM estoque_movimentos WHERE loja_id = ? GROUP BY produto_id').all(lojaId) as { produto_id: string; s: number }[]) saldos.set(r.produto_id, r.s)
    const promos = new Map<string, number>()
    for (const r of db.prepare(`SELECT produto_id, MIN(preco_centavos) AS p FROM promocoes WHERE loja_id = ? AND ativo = 1 AND excluido_em IS NULL AND inicio <= ? AND fim >= ? GROUP BY produto_id`).all(lojaId, hojeDia, hojeDia) as { produto_id: string; p: number }[]) promos.set(r.produto_id, r.p)
    return linhas
      .map((l) => ({
        id: l.id,
        promoCentavos: promos.get(l.id) ?? null,
        saldoMilli: saldos.get(l.id) ?? 0,
        nome: l.nome,
        categoriaId: l.categoria_id,
        categoriaNome: l.categoria_nome,
        unidade: l.unidade,
        precoCentavos: l.preco_centavos,
        custoCentavos: l.custo_centavos,
        fornecedor: l.fornecedor,
        foto: l.foto,
        plu: l.plu,
        ativo: l.ativo === 1,
        codigos: codigos.get(l.id) ?? [],
        atualizadoEm: l.atualizado_em,
        versao: l.versao,
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  }

  function listar(token: string, filtro: FiltroProdutos = {}): ProdutoLinha[] {
    const sv = auth.exigirPermissao(token, 'produtos.ver')
    let r = carregar().filter((p) => p.id !== ID_AVULSO)
    // O custo (quanto a loja paga) é só dos donos.
    if (!sv.permissoes.includes('produtos.custo')) r = r.map((p) => ({ ...p, custoCentavos: 0 }))
    if (!filtro.incluirInativos) r = r.filter((p) => p.ativo)
    if (filtro.categoriaId) r = r.filter((p) => p.categoriaId === filtro.categoriaId)
    const busca = normalizar(filtro.busca ?? '')
    if (busca) r = r.filter((p) => normalizar(p.nome).includes(busca) || p.codigos.some((c) => c.includes(busca)))
    return r
  }

  /** Para o caixa: bipou, achou. Só produto ativo. */
  function porCodigo(token: string, codigo: string): ProdutoLinha | null {
    auth.exigirPermissao(token, 'produtos.ver')
    const c = codigo.trim()
    if (!CODIGO_OK.test(c)) return null
    return carregar('AND p.ativo = 1 AND p.id = (SELECT produto_id FROM produto_codigos_barras WHERE codigo = ?)', c)[0] ?? null
  }

  function validar(d: ProdutoDados): Record<string, string> {
    const e: Record<string, string> = {}
    if (typeof d.nome !== 'string' || d.nome.trim().length < 2) e.nome = 'Informe o nome do produto.'
    else if (d.nome.trim().length > 80) e.nome = 'Nome muito longo (máximo 80 letras).'
    if (d.unidade !== 'UN' && d.unidade !== 'KG') e.unidade = 'Escolha unidade ou quilo.'
    if (!inteiroOk(d.precoCentavos)) e.preco = 'Preço inválido.'
    if (!inteiroOk(d.custoCentavos)) e.custo = 'Custo inválido.'
    else if (inteiroOk(d.precoCentavos) && d.custoCentavos > d.precoCentavos && d.precoCentavos > 0) e.custo = 'O custo está maior que o preço de venda.'
    if (d.foto != null && (typeof d.foto !== 'string' || !/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(d.foto) || d.foto.length > 150_000)) e.foto = 'Foto inválida ou grande demais.'
    if (!Array.isArray(d.codigos) || d.codigos.some((c) => typeof c !== 'string' || !CODIGO_OK.test(c))) e.codigos = 'Código de barras: só números, de 3 a 14 dígitos.'
    else if (new Set(d.codigos).size !== d.codigos.length) e.codigos = 'Há um código repetido na lista.'
    if (d.categoriaId) {
      const c = db.prepare('SELECT 1 AS x FROM categorias WHERE id = ? AND excluido_em IS NULL').get(d.categoriaId)
      if (!c) e.categoria = 'Categoria não encontrada.'
    }
    return e
  }

  function salvar(token: string, d: ProdutoDados): ResultadoSalvar {
    const s = auth.exigirPermissao(token, 'produtos.editar')
    if (!s.permissoes.includes('produtos.custo')) {
      // Sem a permissão do custo, o que vier do formulário é ignorado: vale o custo que já estava gravado.
      const c = d.id ? (db.prepare('SELECT custo_centavos FROM produtos WHERE id = ?').get(d.id) as { custo_centavos: number } | undefined)?.custo_centavos ?? 0 : 0
      d = { ...d, custoCentavos: c }
    }
    const erros = validar(d)
    if (d.plu != null && (!Number.isInteger(d.plu) || d.plu < 1 || d.plu > 99999)) erros.plu = 'Código da balança: de 1 a 99999.'
    else if (d.plu != null && db.prepare('SELECT 1 FROM produtos WHERE plu = ? AND excluido_em IS NULL AND id <> ?').get(d.plu, d.id ?? '')) erros.plu = 'Outro produto já usa este código da balança.'
    if (d.estoqueMilli !== undefined && (!Number.isInteger(d.estoqueMilli) || d.estoqueMilli < 0 || d.estoqueMilli > 99_999_000)) erros.estoque = 'Quantidade inválida.'
    if (Object.keys(erros).length) return { ok: false, erros }
    const nome = d.nome.trim()
    const lojaId = lerConfig(db, 'terminal_loja_id')

    // Código de barras já usado em outro produto: diz qual, para a equipe corrigir na hora.
    for (const c of d.codigos) {
      const dono = db
        .prepare(
          `SELECT p.id, p.nome FROM produto_codigos_barras b JOIN produtos p ON p.id = b.produto_id WHERE b.codigo = ?`,
        )
        .get(c) as { id: string; nome: string } | undefined
      if (dono && dono.id !== d.id) return { ok: false, erros: { codigos: `O código ${c} já pertence a "${dono.nome}".` } }
    }

    return transacao(db, () => {
      const t = hoje()
      if (d.id) {
        const atual = db.prepare('SELECT preco_centavos FROM produtos WHERE id = ? AND excluido_em IS NULL').get(d.id) as { preco_centavos: number } | undefined
        if (!atual) return { ok: false as const, erros: { geral: 'Produto não encontrado.' } }
        const mudouPreco = atual.preco_centavos !== d.precoCentavos
        if (mudouPreco && !s.permissoes.includes('produtos.preco')) throw new ErroNegocio('Sem permissão para alterar o preço de venda.')
        db.prepare(
          `UPDATE produtos SET nome=?, categoria_id=?, unidade=?, preco_centavos=?, custo_centavos=?, fornecedor=?, ativo=?,
                  atualizado_em=?, versao=versao+1 WHERE id=?`,
        ).run(nome, d.categoriaId, d.unidade, d.precoCentavos, d.custoCentavos, d.fornecedor.trim(), d.ativo ? 1 : 0, t, d.id)
        if (mudouPreco) {
          db.prepare('INSERT INTO produto_precos_historico (id, produto_id, preco_antigo_centavos, preco_novo_centavos, usuario_id, data) VALUES (?,?,?,?,?,?)')
            .run(novoId(), d.id, atual.preco_centavos, d.precoCentavos, s.usuario.id, t)
          auditar(db, agora, { usuarioId: s.usuario.id, lojaId, acao: 'PRECO_ALTERADO', detalhe: `${nome}: ${atual.preco_centavos} → ${d.precoCentavos} centavos` })
        }
        if (d.foto !== undefined) db.prepare('UPDATE produtos SET foto = ? WHERE id = ?').run(d.foto, d.id)
        if (d.plu !== undefined) db.prepare('UPDATE produtos SET plu = ? WHERE id = ?').run(d.plu, d.id)
        acertarEstoque(d.id, d.estoqueMilli, false, s, lojaId, t)
        db.prepare('DELETE FROM produto_codigos_barras WHERE produto_id = ?').run(d.id)
        gravarCodigos(d.id, d.codigos, t)
        auditar(db, agora, { usuarioId: s.usuario.id, lojaId, acao: 'PRODUTO_EDITADO', detalhe: nome })
        return { ok: true as const, id: d.id }
      }
      const id = novoId()
      db.prepare(
        `INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
      ).run(id, nome, d.categoriaId, d.unidade, d.precoCentavos, d.custoCentavos, d.fornecedor.trim(), d.ativo ? 1 : 0, t, t)
      db.prepare('INSERT INTO produto_precos_historico (id, produto_id, preco_antigo_centavos, preco_novo_centavos, usuario_id, data) VALUES (?,?,?,?,?,?)')
        .run(novoId(), id, null, d.precoCentavos, s.usuario.id, t)
      if (d.foto) db.prepare('UPDATE produtos SET foto = ? WHERE id = ?').run(d.foto, id)
      if (d.plu != null) db.prepare('UPDATE produtos SET plu = ? WHERE id = ?').run(d.plu, id)
      gravarCodigos(id, d.codigos, t)
      acertarEstoque(id, d.estoqueMilli, true, s, lojaId, t)
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId, acao: 'PRODUTO_CRIADO', detalhe: nome })
      return { ok: true as const, id }
    })
  }

  /** Deixa o estoque desta loja na quantidade informada: no cadastro é entrada; na edição é ajuste (pede permissão). */
  function acertarEstoque(produtoId: string, quer: number | undefined, novo: boolean, s: { usuario: { id: string }; permissoes: string[] }, lojaId: string | null, t: string): void {
    if (quer === undefined || !lojaId) return
    const atual = (db.prepare('SELECT COALESCE(SUM(qtd_milli), 0) AS s FROM estoque_movimentos WHERE loja_id = ? AND produto_id = ?').get(lojaId, produtoId) as { s: number }).s
    const dif = quer - atual
    if (dif === 0) return
    if (!novo && !s.permissoes.includes('estoque.ajustar')) throw new ErroNegocio('Sem permissão para ajustar o estoque.')
    db.prepare('INSERT INTO estoque_movimentos (id, loja_id, produto_id, tipo, qtd_milli, motivo, usuario_id, criado_em) VALUES (?,?,?,?,?,?,?,?)')
      .run(novoId(), lojaId, produtoId, novo ? 'entrada' : 'ajuste', dif, novo ? 'Estoque inicial no cadastro' : 'Ajuste no cadastro do produto', s.usuario.id, t)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId, acao: novo ? 'ESTOQUE_ENTRADA' : 'ESTOQUE_AJUSTE', detalhe: `Cadastro do produto: ${atual} → ${quer}` })
  }

  function gravarCodigos(produtoId: string, codigos: string[], t: string): void {
    const ins = db.prepare('INSERT INTO produto_codigos_barras (codigo, produto_id, criado_em) VALUES (?,?,?)')
    for (const c of codigos) ins.run(c, produtoId, t)
  }

  /** Exclusão lógica: o histórico de vendas continua apontando para o produto. Os códigos ficam livres para reuso. */
  function excluir(token: string, id: string): void {
    const s = auth.exigirPermissao(token, 'produtos.editar')
    transacao(db, () => {
      const p = db.prepare('SELECT nome FROM produtos WHERE id = ? AND excluido_em IS NULL').get(id) as { nome: string } | undefined
      if (!p) throw new ErroNegocio('Produto não encontrado.')
      const t = hoje()
      db.prepare('UPDATE produtos SET excluido_em=?, ativo=0, atualizado_em=?, versao=versao+1 WHERE id=?').run(t, t, id)
      db.prepare('DELETE FROM produto_codigos_barras WHERE produto_id = ?').run(id)
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId: lerConfig(db, 'terminal_loja_id'), acao: 'PRODUTO_EXCLUIDO', detalhe: p.nome })
    })
  }

  function listarCategorias(token: string): CategoriaLinha[] {
    auth.exigirPermissao(token, 'produtos.ver')
    return (
      db
        .prepare(
          `SELECT c.id, c.nome, c.preco_padrao_centavos AS preco,
                  (SELECT COUNT(*) FROM produtos p WHERE p.categoria_id = c.id AND p.excluido_em IS NULL) AS produtos
             FROM categorias c WHERE c.excluido_em IS NULL ORDER BY c.ordem, c.nome`,
        )
        .all() as { id: string; nome: string; preco: number | null; produtos: number }[]
    ).map((c) => ({ id: c.id, nome: c.nome, precoPadraoCentavos: c.preco, produtos: c.produtos }))
  }

  function salvarCategoria(token: string, d: { id?: string; nome: string; precoPadraoCentavos: number | null }): ResultadoSalvar {
    const s = auth.exigirPermissao(token, 'produtos.editar')
    const nome = typeof d.nome === 'string' ? d.nome.trim() : ''
    if (nome.length < 2) return { ok: false, erros: { nome: 'Informe o nome da categoria.' } }
    if (d.precoPadraoCentavos !== null && !inteiroOk(d.precoPadraoCentavos)) return { ok: false, erros: { preco: 'Preço inválido.' } }
    const igual = db.prepare('SELECT id FROM categorias WHERE lower(nome) = lower(?) AND excluido_em IS NULL').get(nome) as { id: string } | undefined
    if (igual && igual.id !== d.id) return { ok: false, erros: { nome: 'Já existe uma categoria com esse nome.' } }
    const t = hoje()
    if (d.id) {
      const r = db.prepare('UPDATE categorias SET nome=?, preco_padrao_centavos=?, atualizado_em=?, versao=versao+1 WHERE id=? AND excluido_em IS NULL').run(nome, d.precoPadraoCentavos, t, d.id)
      if (r.changes === 0) return { ok: false, erros: { geral: 'Categoria não encontrada.' } }
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId: lerConfig(db, 'terminal_loja_id'), acao: 'CATEGORIA_EDITADA', detalhe: nome })
      return { ok: true, id: d.id }
    }
    const id = novoId()
    const ordem = (db.prepare('SELECT COALESCE(MAX(ordem), -1) + 1 AS o FROM categorias').get() as { o: number }).o
    db.prepare('INSERT INTO categorias (id, nome, preco_padrao_centavos, ordem, criado_em, atualizado_em) VALUES (?,?,?,?,?,?)').run(id, nome, d.precoPadraoCentavos, ordem, t, t)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: lerConfig(db, 'terminal_loja_id'), acao: 'CATEGORIA_CRIADA', detalhe: nome })
    return { ok: true, id }
  }

  function excluirCategoria(token: string, id: string): void {
    const s = auth.exigirPermissao(token, 'produtos.editar')
    const usados = (db.prepare('SELECT COUNT(*) AS n FROM produtos WHERE categoria_id = ? AND excluido_em IS NULL').get(id) as { n: number }).n
    if (usados > 0) throw new ErroNegocio(`Esta categoria tem ${usados} produto(s). Mude-os de categoria antes de excluir.`)
    const t = hoje()
    const r = db.prepare('UPDATE categorias SET excluido_em=?, atualizado_em=?, versao=versao+1 WHERE id=? AND excluido_em IS NULL').run(t, t, id)
    if (r.changes === 0) throw new ErroNegocio('Categoria não encontrada.')
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: lerConfig(db, 'terminal_loja_id'), acao: 'CATEGORIA_EXCLUIDA', detalhe: id })
  }

  /**
   * Importa produtos de um CSV. Produto que já tem um dos códigos de barras é ATUALIZADO (nome, categoria, preço, custo);
   * os demais são criados. Com aplicar=false só mostra o que aconteceria. Linha com problema é pulada e explicada.
   */
  function importar(token: string, csv: string, aplicar: boolean): ResultadoImportacao {
    const s = auth.exigirPermissao(token, 'produtos.editar')
    if (csv.length > 5_000_000) throw new ErroNegocio('Planilha grande demais (máximo 5 MB).')
    const lida = interpretarPlanilha(csv)
    const vazio: ResultadoImportacao = { aplicado: false, linhas: [], criar: 0, atualizar: 0, iguais: 0, erros: 0, categoriasNovas: [] }
    if (lida.erroGeral) return { ...vazio, erroGeral: lida.erroGeral }
    if (lida.linhas.length > 5000) throw new ErroNegocio('Máximo de 5000 produtos por importação.')

    const cats = new Map(listarCategorias(token).map((c) => [normalizar(c.nome), c.id]))
    const novas = new Map<string, string>() // normalizado → nome como escrito
    const existentes = carregar()
    const porCodigoMapa = new Map<string, ProdutoLinha>()
    for (const p of existentes) for (const c of p.codigos) porCodigoMapa.set(c, p)
    const porNomeMapa = new Map(existentes.map((p) => [normalizar(p.nome), p]))
    const nomesNoArquivo = new Map<string, number>()
    const usadosNoArquivo = new Map<string, number>()
    const saida: LinhaImportacao[] = []
    const trabalho: { l: (typeof lida.linhas)[number]; atual?: ProdutoLinha }[] = []

    for (const l of lida.linhas) {
      let erro = l.erro
      if (!erro) {
        const donos = new Set(l.codigos.map((c) => porCodigoMapa.get(c)?.id).filter(Boolean))
        if (donos.size > 1) erro = 'Os códigos desta linha pertencem a produtos diferentes já cadastrados.'
        for (const c of l.codigos) {
          const antes = usadosNoArquivo.get(c)
          if (!erro && antes) erro = `O código ${c} já apareceu na linha ${antes}.`
          usadosNoArquivo.set(c, usadosNoArquivo.get(c) ?? l.linha)
        }
      }
      if (!erro && l.codigos.length === 0) {
        const antes = nomesNoArquivo.get(normalizar(l.nome))
        if (antes) erro = `Produto sem código repetido (já está na linha ${antes}).`
        nomesNoArquivo.set(normalizar(l.nome), nomesNoArquivo.get(normalizar(l.nome)) ?? l.linha)
      }
      // Com código: acha pelo código. Sem código: acha pelo nome igual (assim reimportar não duplica).
      const atual = erro ? undefined : l.codigos.length ? l.codigos.map((c) => porCodigoMapa.get(c)).find(Boolean) : porNomeMapa.get(normalizar(l.nome))
      if (!erro) {
        const dados = montar(l, atual, cats)
        const e = validar(dados)
        if (Object.keys(e).length) erro = Object.values(e)[0]
      }
      if (erro) { saida.push({ linha: l.linha, nome: l.nome || '(sem nome)', acao: 'erro', mensagem: erro }); continue }
      const k = normalizar(l.categoria)
      if (k && !cats.has(k) && !novas.has(k)) novas.set(k, l.categoria)
      const dados = montar(l, atual, cats)
      const igual = !!atual && atual.nome === dados.nome && atual.categoriaId === dados.categoriaId && atual.unidade === dados.unidade &&
        atual.precoCentavos === dados.precoCentavos && atual.custoCentavos === dados.custoCentavos && atual.fornecedor === dados.fornecedor &&
        dados.codigos.length === atual.codigos.length
      saida.push({ linha: l.linha, nome: dados.nome, acao: igual ? 'igual' : atual ? 'atualizar' : 'criar' })
      if (!igual) trabalho.push({ l, atual })
    }

    if (aplicar) {
      for (const [k, nome] of novas) {
        const r = salvarCategoria(token, { nome, precoPadraoCentavos: null })
        if (r.ok) cats.set(k, r.id)
      }
      for (const { l, atual } of trabalho) {
        const item = saida.find((x) => x.linha === l.linha) as LinhaImportacao
        try {
          const r = salvar(token, montar(l, atual, cats))
          if (!r.ok) { item.acao = 'erro'; item.mensagem = Object.values(r.erros)[0] }
        } catch (e) {
          item.acao = 'erro'
          item.mensagem = e instanceof ErroNegocio ? e.message : 'Não foi possível salvar esta linha.'
        }
      }
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId: lerConfig(db, 'terminal_loja_id'), acao: 'PRODUTOS_IMPORTADOS', detalhe: `${saida.filter((x) => x.acao === 'criar').length} novos, ${saida.filter((x) => x.acao === 'atualizar').length} atualizados` })
    }
    const conta = (a: LinhaImportacao['acao']): number => saida.filter((x) => x.acao === a).length
    return { aplicado: aplicar, linhas: saida, criar: conta('criar'), atualizar: conta('atualizar'), iguais: conta('igual'), erros: conta('erro'), categoriasNovas: [...novas.values()] }
  }

  function montar(l: { nome: string; codigos: string[]; categoria: string; unidade: 'UN' | 'KG'; precoCentavos: number | null; custoCentavos: number | null; fornecedor: string }, atual: ProdutoLinha | undefined, cats: Map<string, string>): ProdutoDados {
    const k = normalizar(l.categoria)
    return {
      id: atual?.id,
      nome: l.nome.trim(),
      categoriaId: k ? cats.get(k) ?? null : atual?.categoriaId ?? null,
      unidade: l.unidade,
      precoCentavos: l.precoCentavos ?? 0,
      custoCentavos: l.custoCentavos ?? atual?.custoCentavos ?? 0,
      fornecedor: l.fornecedor || atual?.fornecedor || '',
      ativo: atual?.ativo ?? true,
      codigos: [...new Set([...(atual?.codigos ?? []), ...l.codigos])],
    }
  }

  return { listar, importar, porCodigo, salvar, excluir, listarCategorias, salvarCategoria, excluirCategoria }
}
