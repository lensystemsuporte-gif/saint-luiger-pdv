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
  async function zerar(token: string, confirmacao: string, modo: 'tudo' | 'vendas' = 'tudo'): Promise<{ apagados: number }> {
    const s = auth.exigirPermissao(token, 'config.gerenciar')
    if (s.usuario.perfilId !== 'admin') throw new ErroNegocio('Só o Administrador pode zerar o sistema.')
    if (String(confirmacao).trim().toUpperCase() !== 'ZERAR') throw new ErroNegocio('Digite ZERAR para confirmar.')
    const n = await vendasNaNuvem()
    if (n === null) throw new ErroNegocio('Sem conexão com a nuvem agora. Verifique a internet e tente de novo.')
    if (n > 0) throw new ErroNegocio('A nuvem ainda tem as vendas de teste desta loja. Peça para a LenCode limpar a nuvem e depois tente de novo.')
    fazerBackup()
    let apagados = 0
    transacao(db, () => {
      if (modo === 'vendas') {
        // Só vendas e caixas: o estoque volta ao que era antes das vendas; entradas, financeiro e cadastros ficam.
        const ids = (db.prepare("SELECT id FROM estoque_movimentos WHERE tipo IN ('venda','estorno')").all() as { id: string }[]).map((r) => r.id)
        apagados += Number(db.prepare("DELETE FROM estoque_movimentos WHERE tipo IN ('venda','estorno')").run().changes)
        apagados += Number(db.prepare('DELETE FROM cliente_lancamentos WHERE venda_id IS NOT NULL').run().changes)
        for (const t of ['venda_pagamentos', 'venda_itens', 'vendas', 'caixa_movimentos', 'caixa_sessoes']) apagados += Number(db.prepare(`DELETE FROM ${t}`).run().changes)
        db.prepare("DELETE FROM sync_outbox WHERE entidade IN ('venda_pagamentos','venda_itens','vendas','caixa_movimentos','caixa_sessoes','cliente_lancamentos')").run()
        const del = db.prepare("DELETE FROM sync_outbox WHERE entidade = 'estoque_movimentos' AND entidade_id = ?")
        for (const id of ids) del.run(id)
      } else {
        for (const t of TABELAS_ZERAR) apagados += Number(db.prepare(`DELETE FROM ${t}`).run().changes)
        db.prepare('DELETE FROM sync_outbox').run()
      }
    })
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: s.usuario.lojaId, acao: modo === 'vendas' ? 'VENDAS_ZERADAS' : 'SISTEMA_ZERADO', detalhe: `${apagados} registros de teste apagados` })
    return { apagados }
  }
  return { zerar }
}
