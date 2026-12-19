import type { Banco } from '../db/banco'
import type { PromocaoDados, PromocaoLinha, ResultadoSalvar } from '../../shared/ipc'
import type { Auth } from './auth'
import { auditar, lerConfig, novoId, type Relogio } from './base'

/** Dia de hoje (AAAA-MM-DD) no relógio deste computador. */
export function diaLocal(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Preço promocional vigente hoje para o produto nesta loja (o menor, se houver mais de uma), ou null. */
export function precoPromocional(db: Banco, lojaId: string, produtoId: string, hoje: string): number | null {
  const r = db.prepare(`SELECT MIN(preco_centavos) AS p FROM promocoes WHERE loja_id = ? AND produto_id = ? AND ativo = 1 AND excluido_em IS NULL AND inicio <= ? AND fim >= ?`)
    .get(lojaId, produtoId, hoje, hoje) as { p: number | null }
  return r.p
}

const DATA = /^\d{4}-\d{2}-\d{2}$/

export function criarPromocoes(db: Banco, auth: Auth, agora: Relogio) {
  const loja = (): string => lerConfig(db, 'terminal_loja_id') ?? ''

  function listar(token: string): PromocaoLinha[] {
    auth.exigirPermissao(token, 'promocoes.gerenciar')
    const hoje = diaLocal(agora())
    return (db.prepare(`SELECT m.id, m.produto_id, p.nome, p.preco_centavos AS normal, m.preco_centavos AS promo, m.inicio, m.fim, m.ativo
        FROM promocoes m JOIN produtos p ON p.id = m.produto_id WHERE m.loja_id = ? AND m.excluido_em IS NULL ORDER BY m.fim DESC, p.nome`).all(loja()) as
      { id: string; produto_id: string; nome: string; normal: number; promo: number; inicio: string; fim: string; ativo: number }[])
      .map((r) => ({ id: r.id, produtoId: r.produto_id, produtoNome: r.nome, precoNormalCentavos: r.normal, precoPromoCentavos: r.promo, inicio: r.inicio, fim: r.fim, ativo: r.ativo === 1,
        situacao: r.ativo !== 1 ? 'pausada' : r.fim < hoje ? 'encerrada' : r.inicio > hoje ? 'agendada' : 'vigente' }))
  }

  function salvar(token: string, d: PromocaoDados): ResultadoSalvar {
    const s = auth.exigirPermissao(token, 'promocoes.gerenciar')
    const erros: Record<string, string> = {}
    const prod = db.prepare('SELECT id, nome, preco_centavos FROM produtos WHERE id = ? AND excluido_em IS NULL').get(d.produtoId) as { id: string; nome: string; preco_centavos: number } | undefined
    if (!prod) erros.produto = 'Escolha um produto.'
    if (!Number.isInteger(d.precoPromoCentavos) || d.precoPromoCentavos <= 0) erros.preco = 'Informe o preço da promoção.'
    else if (prod && d.precoPromoCentavos >= prod.preco_centavos) erros.preco = 'O preço da promoção precisa ser menor que o preço normal.'
    if (!DATA.test(d.inicio ?? '')) erros.inicio = 'Data de início inválida.'
    if (!DATA.test(d.fim ?? '')) erros.fim = 'Data final inválida.'
    else if (DATA.test(d.inicio ?? '') && d.fim < d.inicio) erros.fim = 'A data final não pode ser antes do início.'
    if (Object.keys(erros).length) return { ok: false, erros }
    const t = agora().toISOString()
    const detalhe = `${prod!.nome}: ${d.precoPromoCentavos} de ${d.inicio} a ${d.fim}${d.ativo ? '' : ' (pausada)'}`
    if (d.id) {
      const r = db.prepare('UPDATE promocoes SET produto_id=?, preco_centavos=?, inicio=?, fim=?, ativo=?, atualizado_em=?, versao=versao+1 WHERE id=? AND loja_id=? AND excluido_em IS NULL')
        .run(d.produtoId, d.precoPromoCentavos, d.inicio, d.fim, d.ativo ? 1 : 0, t, d.id, loja())
      if (r.changes === 0) return { ok: false, erros: { geral: 'Promoção não encontrada.' } }
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'PROMOCAO_EDITADA', detalhe })
      return { ok: true, id: d.id }
    }
    const id = novoId()
    db.prepare('INSERT INTO promocoes (id, loja_id, produto_id, preco_centavos, inicio, fim, ativo, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(id, loja(), d.produtoId, d.precoPromoCentavos, d.inicio, d.fim, d.ativo ? 1 : 0, t, t)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'PROMOCAO_CRIADA', detalhe })
    return { ok: true, id }
  }

  function excluir(token: string, id: string): void {
    const s = auth.exigirPermissao(token, 'promocoes.gerenciar')
    const t = agora().toISOString()
    db.prepare('UPDATE promocoes SET excluido_em=?, atualizado_em=?, versao=versao+1 WHERE id=? AND loja_id=? AND excluido_em IS NULL').run(t, t, id, loja())
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'PROMOCAO_EXCLUIDA', detalhe: id })
  }

  return { listar, salvar, excluir }
}
