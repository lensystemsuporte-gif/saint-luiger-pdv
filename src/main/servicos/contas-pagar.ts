import type { Banco } from '../db/banco'
import type { ContaPagarDados, ContaPagarLinha, ResultadoSalvar } from '../../shared/ipc'
import type { Auth } from './auth'
import { auditar, lerConfig, novoId, ErroNegocio, type Relogio } from './base'
import { diaLocal } from './promocoes'

const DATA = /^\d{4}-\d{2}-\d{2}$/

/** Contas a pagar da loja. Pagar uma conta lança a despesa no Fluxo de caixa, na mesma operação. */
export function criarContasPagar(db: Banco, auth: Auth, agora: Relogio) {
  const loja = (): string => lerConfig(db, 'terminal_loja_id') ?? ''
  const PERM = 'financeiro.lancar'

  function listar(token: string): ContaPagarLinha[] {
    auth.exigirPermissao(token, PERM)
    const hoje = diaLocal(agora())
    const linhas = db.prepare(`SELECT id, descricao, fornecedor, valor_centavos, vencimento, pago_em FROM contas_pagar
      WHERE loja_id = ? AND excluido_em IS NULL ORDER BY (pago_em IS NOT NULL), vencimento, descricao`).all(loja()) as
      { id: string; descricao: string; fornecedor: string; valor_centavos: number; vencimento: string; pago_em: string | null }[]
    return linhas.map((r) => ({
      id: r.id, descricao: r.descricao, fornecedor: r.fornecedor, valorCentavos: r.valor_centavos, vencimento: r.vencimento, pagoEm: r.pago_em,
      situacao: r.pago_em ? 'paga' : r.vencimento < hoje ? 'vencida' : r.vencimento === hoje ? 'vence_hoje' : 'a_vencer',
    }))
  }

  function salvar(token: string, d: ContaPagarDados): ResultadoSalvar {
    const s = auth.exigirPermissao(token, PERM)
    const erros: Record<string, string> = {}
    if (!(d.descricao ?? '').trim()) erros.descricao = 'Diga o que é a conta.'
    if (!Number.isInteger(d.valorCentavos) || d.valorCentavos <= 0) erros.valor = 'Informe o valor.'
    if (!DATA.test(d.vencimento ?? '')) erros.vencimento = 'Data de vencimento inválida.'
    if (Object.keys(erros).length) return { ok: false, erros }
    const t = agora().toISOString()
    const detalhe = `${d.descricao.trim()}: ${d.valorCentavos} vence ${d.vencimento}`
    if (d.id) {
      const r = db.prepare('UPDATE contas_pagar SET descricao=?, fornecedor=?, valor_centavos=?, vencimento=?, atualizado_em=?, versao=versao+1 WHERE id=? AND loja_id=? AND excluido_em IS NULL AND pago_em IS NULL')
        .run(d.descricao.trim(), (d.fornecedor ?? '').trim(), d.valorCentavos, d.vencimento, t, d.id, loja())
      if (r.changes === 0) return { ok: false, erros: { geral: 'Conta não encontrada ou já paga.' } }
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'CONTA_PAGAR_EDITADA', detalhe })
      return { ok: true, id: d.id }
    }
    const id = novoId()
    db.prepare('INSERT INTO contas_pagar (id, loja_id, descricao, fornecedor, valor_centavos, vencimento, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?)')
      .run(id, loja(), d.descricao.trim(), (d.fornecedor ?? '').trim(), d.valorCentavos, d.vencimento, t, t)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'CONTA_PAGAR_CRIADA', detalhe })
    return { ok: true, id }
  }

  function pagar(token: string, id: string): void {
    const s = auth.exigirPermissao(token, PERM)
    const c = db.prepare('SELECT descricao, fornecedor, valor_centavos FROM contas_pagar WHERE id = ? AND loja_id = ? AND excluido_em IS NULL AND pago_em IS NULL')
      .get(id, loja()) as { descricao: string; fornecedor: string; valor_centavos: number } | undefined
    if (!c) throw new ErroNegocio('Conta não encontrada ou já paga.')
    const t = agora().toISOString()
    const lanc = novoId()
    db.exec('BEGIN IMMEDIATE')
    try {
      db.prepare('INSERT INTO lancamentos (id, loja_id, tipo, categoria, descricao, valor_centavos, data, usuario_id, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .run(lanc, loja(), 'despesa', 'Contas a pagar', c.fornecedor ? `${c.descricao} (${c.fornecedor})` : c.descricao, c.valor_centavos, diaLocal(agora()), s.usuario.id, t, t)
      db.prepare('UPDATE contas_pagar SET pago_em=?, lancamento_id=?, atualizado_em=?, versao=versao+1 WHERE id=?').run(t, lanc, t, id)
      db.exec('COMMIT')
    } catch (e) { db.exec('ROLLBACK'); throw e }
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'CONTA_PAGAR_PAGA', detalhe: `${c.descricao}: ${c.valor_centavos}` })
  }

  function excluir(token: string, id: string): void {
    const s = auth.exigirPermissao(token, PERM)
    const t = agora().toISOString()
    db.prepare('UPDATE contas_pagar SET excluido_em=?, atualizado_em=?, versao=versao+1 WHERE id=? AND loja_id=? AND excluido_em IS NULL AND pago_em IS NULL').run(t, t, id, loja())
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'CONTA_PAGAR_EXCLUIDA', detalhe: id })
  }

  return { listar, salvar, pagar, excluir }
}
