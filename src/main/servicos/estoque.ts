import { diaLocal } from './promocoes'
import type { Banco } from '../db/banco'
import { transacao } from '../db/banco'
import type { MovimentoEstoque, ValidadeLinha, SaldoEstoque, StatusEstoque } from '../../shared/ipc'
import type { Auth } from './auth'
import { auditar, ErroNegocio, lerConfig, novoId, type Relogio } from './base'

export function statusDoSaldo(saldo: number, minimo: number): StatusEstoque {
  if (saldo < 0) return 'negativo'
  if (saldo === 0) return 'zerado'
  if (minimo > 0 && saldo <= minimo) return 'baixo'
  return 'ok'
}

/** Baixa de venda, chamada de dentro da transação da venda. Venda nunca é bloqueada por estoque: o saldo pode ficar negativo e vira alerta. */
export function baixarPorVenda(db: Banco, lojaId: string, vendaId: string, usuarioId: string, itens: { produtoId: string; qtdMilli: number }[], quando: string): void {
  const ins = db.prepare(`INSERT INTO estoque_movimentos (id, loja_id, produto_id, tipo, qtd_milli, motivo, usuario_id, referencia_id, criado_em) VALUES (?,?,?,?,?,?,?,?,?)`)
  for (const i of itens) ins.run(novoId(), lojaId, i.produtoId, 'venda', -i.qtdMilli, '', usuarioId, vendaId, quando)
}

export function criarEstoque(db: Banco, auth: Auth, agora: Relogio) {
  const loja = (): string => {
    const l = lerConfig(db, 'terminal_loja_id')
    if (!l) throw new ErroNegocio('Este computador ainda não foi configurado.')
    return l
  }
  const produtoAtivo = (id: string): { nome: string; unidade: 'UN' | 'KG' } => {
    const p = db.prepare('SELECT nome, unidade FROM produtos WHERE id = ? AND excluido_em IS NULL').get(id) as { nome: string; unidade: 'UN' | 'KG' } | undefined
    if (!p) throw new ErroNegocio('Produto não encontrado.')
    return p
  }
  const saldoDe = (lojaId: string, produtoId: string): number =>
    (db.prepare('SELECT COALESCE(SUM(qtd_milli), 0) AS s FROM estoque_movimentos WHERE loja_id = ? AND produto_id = ?').get(lojaId, produtoId) as { s: number }).s

  function saldos(token: string): SaldoEstoque[] {
    auth.exigirPermissao(token, 'estoque.ver')
    const l = loja()
    const linhas = db
      .prepare(
        `SELECT p.id AS produto_id, p.nome, c.nome AS categoria, p.unidade,
                COALESCE((SELECT SUM(m.qtd_milli) FROM estoque_movimentos m WHERE m.produto_id = p.id AND m.loja_id = ?), 0) AS saldo,
                COALESCE((SELECT pl.estoque_minimo_milli FROM produto_loja pl WHERE pl.produto_id = p.id AND pl.loja_id = ?), 0) AS minimo
           FROM produtos p LEFT JOIN categorias c ON c.id = p.categoria_id
          WHERE p.excluido_em IS NULL AND p.ativo = 1 AND p.id <> '5a1e0000-0000-4000-8000-0000000a0001'`,
      )
      .all(l, l) as { produto_id: string; nome: string; categoria: string | null; unidade: 'UN' | 'KG'; saldo: number; minimo: number }[]
    return linhas
      .map((r) => ({ produtoId: r.produto_id, nome: r.nome, categoriaNome: r.categoria, unidade: r.unidade, saldoMilli: r.saldo, minimoMilli: r.minimo, status: statusDoSaldo(r.saldo, r.minimo) }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  }

  function movimentar(token: string, d: { produtoId: string; tipo: 'entrada' | 'perda' | 'saida'; qtdMilli: number; motivo: string; lote?: string; validade?: string }): void {
    const s = auth.exigirPermissao(token, 'estoque.movimentar')
    if (!['entrada', 'perda', 'saida'].includes(d.tipo)) throw new ErroNegocio('Tipo de movimento inválido.')
    if (!Number.isInteger(d.qtdMilli) || d.qtdMilli <= 0 || d.qtdMilli > 9_999_999) throw new ErroNegocio('Quantidade inválida.')
    const motivo = (d.motivo ?? '').trim().slice(0, 120)
    if (d.tipo !== 'entrada' && motivo.length < 3) throw new ErroNegocio('Informe o motivo (ex.: derreteu, vencido, quebrou).')
    const lote = d.tipo === 'entrada' ? (d.lote ?? '').trim().slice(0, 30) || null : null
    const validade = d.tipo === 'entrada' && d.validade ? d.validade : null
    if (validade && (!/^\d{4}-\d{2}-\d{2}$/.test(validade) || Number.isNaN(Date.parse(validade)))) throw new ErroNegocio('Data de validade inválida.')
    const p = produtoAtivo(d.produtoId)
    if (p.unidade === 'UN' && d.qtdMilli % 1000 !== 0) throw new ErroNegocio(`${p.nome} é contado em unidades inteiras.`)
    const l = loja()
    transacao(db, () => {
      db.prepare('INSERT INTO estoque_movimentos (id, loja_id, produto_id, tipo, qtd_milli, motivo, usuario_id, criado_em, lote, validade) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .run(novoId(), l, d.produtoId, d.tipo, d.tipo === 'entrada' ? d.qtdMilli : -d.qtdMilli, motivo, s.usuario.id, agora().toISOString(), lote, validade)
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId: l, acao: `ESTOQUE_${d.tipo.toUpperCase()}`, detalhe: `${p.nome}: ${d.qtdMilli} ${motivo}` })
    })
  }

  /** Contagem física: grava a diferença entre o que o sistema achava e o que foi contado. */
  function ajustar(token: string, d: { produtoId: string; contadoMilli: number; motivo: string }): { diferencaMilli: number } {
    const s = auth.exigirPermissao(token, 'estoque.ajustar')
    if (!Number.isInteger(d.contadoMilli) || d.contadoMilli < 0 || d.contadoMilli > 9_999_999) throw new ErroNegocio('Quantidade contada inválida.')
    const p = produtoAtivo(d.produtoId)
    if (p.unidade === 'UN' && d.contadoMilli % 1000 !== 0) throw new ErroNegocio(`${p.nome} é contado em unidades inteiras.`)
    const l = loja()
    return transacao(db, () => {
      const dif = d.contadoMilli - saldoDe(l, d.produtoId)
      if (dif !== 0) {
        db.prepare('INSERT INTO estoque_movimentos (id, loja_id, produto_id, tipo, qtd_milli, motivo, usuario_id, criado_em) VALUES (?,?,?,?,?,?,?,?)')
          .run(novoId(), l, d.produtoId, 'ajuste', dif, (d.motivo ?? '').trim().slice(0, 120) || 'Contagem de inventário', s.usuario.id, agora().toISOString())
        auditar(db, agora, { usuarioId: s.usuario.id, lojaId: l, acao: 'ESTOQUE_AJUSTE', detalhe: `${p.nome}: diferença ${dif}` })
      }
      return { diferencaMilli: dif }
    })
  }

  /** Entrada rápida: várias entradas de uma vez (tudo ou nada). */
  function entradaLote(token: string, itens: { produtoId: string; qtdMilli: number; lote?: string; validade?: string }[], motivoBruto: string): { itens: number } {
    const s = auth.exigirPermissao(token, 'estoque.movimentar')
    if (!Array.isArray(itens) || itens.length === 0 || itens.length > 500) throw new ErroNegocio('Adicione pelo menos um produto.')
    const motivo = (motivoBruto ?? '').trim().slice(0, 120) || 'Entrada de mercadoria'
    const l = loja()
    const validos = itens.map((d) => {
      if (!Number.isInteger(d.qtdMilli) || d.qtdMilli <= 0 || d.qtdMilli > 9_999_999) throw new ErroNegocio('Quantidade inválida.')
      const p = produtoAtivo(String(d.produtoId))
      if (p.unidade === 'UN' && d.qtdMilli % 1000 !== 0) throw new ErroNegocio(`${p.nome} é contado em unidades inteiras.`)
      const validade = d.validade ? String(d.validade) : null
      if (validade && (!/^\d{4}-\d{2}-\d{2}$/.test(validade) || Number.isNaN(Date.parse(validade)))) throw new ErroNegocio(`Validade inválida em ${p.nome}.`)
      return { ...d, nome: p.nome, lote: String(d.lote ?? '').trim().slice(0, 30) || null, validade }
    })
    const t = agora().toISOString()
    transacao(db, () => {
      const ins = db.prepare('INSERT INTO estoque_movimentos (id, loja_id, produto_id, tipo, qtd_milli, motivo, usuario_id, criado_em, lote, validade) VALUES (?,?,?,?,?,?,?,?,?,?)')
      for (const d of validos) ins.run(novoId(), l, d.produtoId, 'entrada', d.qtdMilli, motivo, s.usuario.id, t, d.lote, d.validade)
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId: l, acao: 'ESTOQUE_ENTRADA', detalhe: `${validos.length} produtos: ${validos.map((d) => `${d.nome} +${d.qtdMilli / 1000}`).join(', ').slice(0, 400)}` })
    })
    return { itens: validos.length }
  }

  /** Contagem: grava de uma vez a diferença de cada produto contado (tudo ou nada). */
  function contagemLote(token: string, itens: { produtoId: string; contadoMilli: number }[]): { ajustados: number } {
    const s = auth.exigirPermissao(token, 'estoque.ajustar')
    if (!Array.isArray(itens) || itens.length === 0 || itens.length > 2000) throw new ErroNegocio('Conte pelo menos um produto.')
    const l = loja()
    const validos = itens.map((d) => {
      if (!Number.isInteger(d.contadoMilli) || d.contadoMilli < 0 || d.contadoMilli > 9_999_999) throw new ErroNegocio('Quantidade contada inválida.')
      const p = produtoAtivo(String(d.produtoId))
      if (p.unidade === 'UN' && d.contadoMilli % 1000 !== 0) throw new ErroNegocio(`${p.nome} é contado em unidades inteiras.`)
      return { ...d, nome: p.nome }
    })
    const t = agora().toISOString()
    return transacao(db, () => {
      let n = 0
      const ins = db.prepare('INSERT INTO estoque_movimentos (id, loja_id, produto_id, tipo, qtd_milli, motivo, usuario_id, criado_em) VALUES (?,?,?,?,?,?,?,?)')
      const difs: string[] = []
      for (const d of validos) {
        const dif = d.contadoMilli - saldoDe(l, d.produtoId)
        if (dif === 0) continue
        ins.run(novoId(), l, d.produtoId, 'ajuste', dif, 'Contagem de estoque', s.usuario.id, t)
        difs.push(`${d.nome} ${dif > 0 ? '+' : ''}${dif / 1000}`); n++
      }
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId: l, acao: 'ESTOQUE_CONTAGEM', detalhe: `${validos.length} contados, ${n} com diferença: ${difs.join(', ').slice(0, 400)}` })
      return { ajustados: n }
    })
  }

  function minimo(token: string, produtoId: string, minimoMilli: number): void {
    const s = auth.exigirPermissao(token, 'estoque.ajustar')
    if (!Number.isInteger(minimoMilli) || minimoMilli < 0 || minimoMilli > 9_999_999) throw new ErroNegocio('Estoque mínimo inválido.')
    produtoAtivo(produtoId)
    const l = loja()
    db.prepare(
      `INSERT INTO produto_loja (produto_id, loja_id, estoque_minimo_milli, atualizado_em) VALUES (?,?,?,?)
       ON CONFLICT(produto_id, loja_id) DO UPDATE SET estoque_minimo_milli = excluded.estoque_minimo_milli, atualizado_em = excluded.atualizado_em, versao = versao + 1`,
    ).run(produtoId, l, minimoMilli, agora().toISOString())
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: l, acao: 'ESTOQUE_MINIMO', detalhe: `${produtoId}: ${minimoMilli}` })
  }

  function historico(token: string, produtoId: string): MovimentoEstoque[] {
    auth.exigirPermissao(token, 'estoque.ver')
    return (
      db
        .prepare(
          `SELECT m.id, m.tipo, m.qtd_milli, m.motivo, u.nome AS usuario, m.criado_em
             FROM estoque_movimentos m LEFT JOIN usuarios u ON u.id = m.usuario_id
            WHERE m.loja_id = ? AND m.produto_id = ? ORDER BY m.criado_em DESC, m.rowid DESC LIMIT 100`,
        )
        .all(loja(), produtoId) as { id: string; tipo: string; qtd_milli: number; motivo: string; usuario: string | null; criado_em: string }[]
    ).map((r) => ({ id: r.id, tipo: r.tipo, qtdMilli: r.qtd_milli, motivo: r.motivo, usuarioNome: r.usuario, criadoEm: r.criado_em }))
  }

  /** Lotes com validade vencida ou vencendo (até 30 dias), só de produtos que ainda têm estoque. */
  function validades(token: string): ValidadeLinha[] {
    auth.exigirPermissao(token, 'estoque.ver')
    const l = loja(), hoje = diaLocal(agora())
    const lim = diaLocal(new Date(agora().getTime() + 30 * 86_400_000))
    const rows = db.prepare(`SELECT m.produto_id, p.nome, p.unidade, m.lote, m.validade, m.qtd_milli FROM estoque_movimentos m JOIN produtos p ON p.id = m.produto_id
      WHERE m.loja_id = ? AND m.tipo = 'entrada' AND m.validade IS NOT NULL AND m.validade <= ? ORDER BY m.validade, p.nome`).all(l, lim) as { produto_id: string; nome: string; unidade: 'UN' | 'KG'; lote: string | null; validade: string; qtd_milli: number }[]
    return rows.filter((r) => saldoDe(l, r.produto_id) > 0).map((r) => ({
      produtoId: r.produto_id, nome: r.nome, unidade: r.unidade, lote: r.lote, validade: r.validade, qtdMilli: r.qtd_milli,
      dias: Math.round((Date.parse(r.validade) - Date.parse(hoje)) / 86_400_000),
    }))
  }

  /**
   * A funcionária avisa que um produto acabou: o estoque dele nesta loja vai para 0 na hora (ajuste)
   * e vira um registro na auditoria, que sobe para a nuvem; de lá os donos recebem a notificação no celular.
   */
  function avisarFalta(token: string, produtoIds: string[], _obs = ''): { avisados: number; repetidos: number } {
    const s = auth.exigirPermissao(token, 'pdv.vender')
    const ids = [...new Set((Array.isArray(produtoIds) ? produtoIds : []).map(String))].slice(0, 30)
    if (!ids.length) throw new ErroNegocio('Escolha o produto que acabou.')
    const lojaId = lerConfig(db, 'terminal_loja_id')
    const umaHora = new Date(agora().getTime() - 3600_000).toISOString()
    let avisados = 0, repetidos = 0
    transacao(db, () => {
      for (const id of ids) {
        const p = db.prepare('SELECT nome FROM produtos WHERE id = ? AND excluido_em IS NULL').get(id) as { nome: string } | undefined
        if (!p) continue
        const detalhe = p.nome.slice(0, 140)
        // Zera o estoque deste produto na loja (se ainda não estiver em 0).
        const saldo = saldoDe(lojaId!, id)
        if (saldo !== 0) db.prepare('INSERT INTO estoque_movimentos (id, loja_id, produto_id, tipo, qtd_milli, motivo, usuario_id, criado_em) VALUES (?,?,?,?,?,?,?,?)').run(novoId(), lojaId, id, 'ajuste', -saldo, `Esgotado (avisado por ${s.usuario.nome})`.slice(0, 120), s.usuario.id, agora().toISOString())
        // O mesmo produto avisado há menos de 1 hora não manda de novo (evita notificação repetida).
        if (db.prepare("SELECT 1 FROM auditoria WHERE acao = 'PRODUTO_ACABOU' AND data >= ? AND (detalhe = ? OR detalhe LIKE ?)").get(umaHora, p.nome, p.nome + ' — %')) { repetidos++; continue }
        auditar(db, agora, { usuarioId: s.usuario.id, lojaId, acao: 'PRODUTO_ACABOU', detalhe })
        avisados++
      }
    })
    return { avisados, repetidos }
  }

  return { saldos, movimentar, ajustar, entradaLote, contagemLote, minimo, historico, validades, avisarFalta }
}
