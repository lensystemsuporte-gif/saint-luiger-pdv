import type { Banco } from '../db/banco'
import { transacao } from '../db/banco'
import type { ClienteDados, ClienteLinha, ClienteMovimento, ResultadoSalvar } from '../../shared/ipc'
import type { Auth } from './auth'
import { auditar, ErroNegocio, lerConfig, novoId, type Relogio } from './base'

/** Saldo devedor = fiados de vendas NÃO canceladas − pagamentos recebidos. Nunca é um número guardado: é sempre a conta. */
export const SQL_SALDO = `(
  COALESCE((SELECT SUM(l.valor_centavos) FROM cliente_lancamentos l LEFT JOIN vendas v ON v.id = l.venda_id
             WHERE l.cliente_id = c.id AND l.tipo = 'fiado' AND (v.id IS NULL OR v.status = 'concluida')), 0)
  - COALESCE((SELECT SUM(l.valor_centavos) FROM cliente_lancamentos l WHERE l.cliente_id = c.id AND l.tipo = 'pagamento'), 0))`

const FORMAS_RECEBER = ['dinheiro', 'pix', 'cartao_debito', 'cartao_credito']

export function saldoDoCliente(db: Banco, clienteId: string): number {
  return (db.prepare(`SELECT ${SQL_SALDO} AS s FROM clientes c WHERE c.id = ?`).get(clienteId) as { s: number } | undefined)?.s ?? 0
}

/** Cadastro de clientes, fiado e recebimentos. Sempre da loja deste computador. */
export function criarClientes(db: Banco, auth: Auth, agora: Relogio) {
  const loja = (): string => lerConfig(db, 'terminal_loja_id') ?? ''

  function listar(token: string): ClienteLinha[] {
    let ok = true
    try { auth.exigirPermissao(token, 'clientes.ver') } catch { ok = false }
    if (!ok) auth.exigirPermissao(token, 'pdv.cliente')
    return (db.prepare(`SELECT c.id, c.nome, c.telefone, c.cpf, c.limite_centavos AS limite, c.ativo, ${SQL_SALDO} AS saldo
        FROM clientes c WHERE c.loja_id = ? AND c.excluido_em IS NULL ORDER BY c.nome COLLATE NOCASE`).all(loja()) as
      { id: string; nome: string; telefone: string; cpf: string; limite: number; ativo: number; saldo: number }[])
      .map((r) => ({ id: r.id, nome: r.nome, telefone: r.telefone, cpf: r.cpf, limiteCentavos: r.limite, ativo: r.ativo === 1, saldoCentavos: r.saldo }))
  }

  function salvar(token: string, d: ClienteDados): ResultadoSalvar {
    const s = auth.exigirPermissao(token, 'clientes.ver')
    const erros: Record<string, string> = {}
    const nome = typeof d.nome === 'string' ? d.nome.trim() : ''
    if (nome.length < 2 || nome.length > 80) erros.nome = 'Informe o nome (2 a 80 letras).'
    const telefone = (d.telefone ?? '').replace(/[^\d()+\- ]/g, '').slice(0, 20)
    const cpf = (d.cpf ?? '').replace(/\D/g, '')
    if (cpf !== '' && cpf.length !== 11) erros.cpf = 'CPF precisa ter 11 números (ou deixe em branco).'
    if (!Number.isInteger(d.limiteCentavos) || d.limiteCentavos < 0 || d.limiteCentavos > 99_999_999) erros.limite = 'Limite inválido.'
    if (Object.keys(erros).length) return { ok: false, erros }
    const t = agora().toISOString()
    if (d.id) {
      const r = db.prepare('UPDATE clientes SET nome=?, telefone=?, cpf=?, limite_centavos=?, ativo=?, atualizado_em=?, versao=versao+1 WHERE id=? AND loja_id=? AND excluido_em IS NULL')
        .run(nome, telefone, cpf, d.limiteCentavos, d.ativo ? 1 : 0, t, d.id, loja())
      if (r.changes === 0) return { ok: false, erros: { geral: 'Cliente não encontrado.' } }
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'CLIENTE_EDITADO', detalhe: `${nome}, limite ${d.limiteCentavos}` })
      return { ok: true, id: d.id }
    }
    const id = novoId()
    db.prepare('INSERT INTO clientes (id, loja_id, nome, telefone, cpf, limite_centavos, ativo, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(id, loja(), nome, telefone, cpf, d.limiteCentavos, d.ativo ? 1 : 0, t, t)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'CLIENTE_CRIADO', detalhe: `${nome}, limite ${d.limiteCentavos}` })
    return { ok: true, id }
  }

  function movimentos(token: string, clienteId: string): ClienteMovimento[] {
    auth.exigirPermissao(token, 'clientes.ver')
    return (db.prepare(`SELECT l.id, l.tipo, l.valor_centavos AS valor, l.forma, l.criado_em AS em, v.numero AS venda, v.status AS vstatus, u.nome AS usuario
        FROM cliente_lancamentos l LEFT JOIN vendas v ON v.id = l.venda_id JOIN usuarios u ON u.id = l.usuario_id
        WHERE l.cliente_id = ? AND l.loja_id = ? ORDER BY l.criado_em DESC LIMIT 300`).all(clienteId, loja()) as
      { id: string; tipo: 'fiado' | 'pagamento'; valor: number; forma: string; em: string; venda: number | null; vstatus: string | null; usuario: string }[])
      .map((r) => ({ id: r.id, tipo: r.tipo, valorCentavos: r.valor, forma: r.forma, criadoEm: r.em, vendaNumero: r.venda, vendaCancelada: r.vstatus === 'cancelada', usuarioNome: r.usuario }))
  }

  /** Recebe um pagamento do cliente. Se for dinheiro e houver caixa aberto, entra no caixa como suprimento, para o fechamento bater. */
  function receber(token: string, d: { clienteId: string; valorCentavos: number; forma: string }): void {
    const s = auth.exigirPermissao(token, 'clientes.ver')
    if (!Number.isInteger(d.valorCentavos) || d.valorCentavos <= 0 || d.valorCentavos > 99_999_999) throw new ErroNegocio('Informe um valor maior que zero.')
    if (!FORMAS_RECEBER.includes(d.forma)) throw new ErroNegocio('Forma de pagamento inválida.')
    transacao(db, () => {
      const c = db.prepare('SELECT id, nome FROM clientes WHERE id = ? AND loja_id = ? AND excluido_em IS NULL').get(d.clienteId, loja()) as { id: string; nome: string } | undefined
      if (!c) throw new ErroNegocio('Cliente não encontrado.')
      const saldo = saldoDoCliente(db, c.id)
      if (d.valorCentavos > saldo) throw new ErroNegocio('O valor é maior que a dívida do cliente.')
      const t = agora().toISOString()
      db.prepare('INSERT INTO cliente_lancamentos (id, cliente_id, loja_id, tipo, valor_centavos, forma, usuario_id, criado_em) VALUES (?,?,?,?,?,?,?,?)')
        .run(novoId(), c.id, loja(), 'pagamento', d.valorCentavos, d.forma, s.usuario.id, t)
      if (d.forma === 'dinheiro') {
        const sessao = db.prepare('SELECT id FROM caixa_sessoes WHERE terminal_id = ? AND fechada_em IS NULL').get(lerConfig(db, 'terminal_id') ?? '') as { id: string } | undefined
        if (sessao) db.prepare("INSERT INTO caixa_movimentos (id, caixa_sessao_id, loja_id, tipo, valor_centavos, motivo, usuario_id, criado_em) VALUES (?,?,?,'suprimento',?,?,?,?)")
          .run(novoId(), sessao.id, loja(), d.valorCentavos, `Recebimento de fiado: ${c.nome}`, s.usuario.id, t)
      }
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId: loja(), acao: 'FIADO_RECEBIDO', detalhe: `${c.nome}: ${d.valorCentavos} centavos (${d.forma})` })
    })
  }

  return { listar, salvar, movimentos, receber }
}
