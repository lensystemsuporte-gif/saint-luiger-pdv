import { transacao, type Banco } from '../db/banco'
import type { Auth } from './auth'
import { auditar, ErroNegocio, type Relogio } from './base'

/** Tabelas de MOVIMENTO apagadas ao zerar (a ordem respeita as ligações entre elas). O cadastro fica. */
export const TABELAS_ZERAR = ['venda_pagamentos', 'venda_itens', 'cliente_lancamentos', 'vendas', 'caixa_movimentos', 'caixa_sessoes', 'estoque_movimentos', 'lancamentos', 'contas_pagar', 'chat_mensagens', 'auditoria'] as const

/**
 * "Zerar dados de teste" antes de começar a usar de verdade: apaga vendas, caixas, estoque, financeiro, fiado, chat e auditoria.
 * Mantém loja, configuração, produtos, preços, fotos, custos, promoções, funcionários, permissões e clientes.
 * Só o Administrador; exige digitar ZERAR; faz backup antes; e só roda depois de a nuvem ter sido limpa
 * (senão as vendas novas, que recomeçam do nº 1, bateriam com as de teste lá).
 */
export function criarZerar(db: Banco, auth: Auth, agora: Relogio, vendasNaNuvem: () => Promise<number | null>, fazerBackup: () => void) {
  async function zerar(token: string, confirmacao: string): Promise<{ apagados: number }> {
    const s = auth.exigirPermissao(token, 'config.gerenciar')
    if (s.usuario.perfilId !== 'admin') throw new ErroNegocio('Só o Administrador pode zerar o sistema.')
    if (String(confirmacao).trim().toUpperCase() !== 'ZERAR') throw new ErroNegocio('Digite ZERAR para confirmar.')
    const n = await vendasNaNuvem()
    if (n === null) throw new ErroNegocio('Sem conexão com a nuvem agora. Verifique a internet e tente de novo.')
    if (n > 0) throw new ErroNegocio('A nuvem ainda tem as vendas de teste. Peça para a LenCode rodar o "passo 14" no Supabase e depois tente de novo.')
    fazerBackup()
    let apagados = 0
    transacao(db, () => {
      for (const t of TABELAS_ZERAR) apagados += Number(db.prepare(`DELETE FROM ${t}`).run().changes)
      db.prepare('DELETE FROM sync_outbox').run()
    })
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: s.usuario.lojaId, acao: 'SISTEMA_ZERADO', detalhe: `${apagados} registros de teste apagados` })
    return { apagados }
  }
  return { zerar }
}
