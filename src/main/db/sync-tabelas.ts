/**
 * Tabelas que sobem para a nuvem, na ordem em que precisam chegar (quem é referenciado vem antes).
 * modo 'ignorar': cria se não existir (reenviar não duplica); com `versao`, depois atualiza se a nuvem estiver atrás.
 * modo 'mesclar': cria ou atualiza (tabelas sem controle de versão).
 */
export interface TabelaSync {
  nome: string
  pk: string[]
  bools?: string[]
  versao?: boolean
  modo: 'ignorar' | 'mesclar'
  /** Linha só sobe se isto for verdade (ex.: administração, com loja nula, é registrada pelo texto da tela Nuvem). */
  onde?: string
  /** Se a linha sumir daqui, some de lá também. */
  apagavel?: boolean
  /** Alterar só estas colunas dispara envio (evita enviar a cada login). */
  colunasUpdate?: string[]
}

/** Lista da migração 7 (já publicada: NÃO alterar). Tabelas novas entram em TABELAS_SYNC_NOVAS. */
export const TABELAS_SYNC_V7: TabelaSync[] = [
  { nome: 'categorias', pk: ['id'], versao: true, modo: 'ignorar' },
  { nome: 'produtos', pk: ['id'], bools: ['ativo'], versao: true, modo: 'ignorar' },
  { nome: 'produto_codigos_barras', pk: ['codigo'], modo: 'mesclar', apagavel: true },
  { nome: 'produto_precos_historico', pk: ['id'], modo: 'ignorar' },
  { nome: 'usuarios', pk: ['id'], bools: ['ativo'], versao: true, modo: 'ignorar', onde: 'loja_id IS NOT NULL',
    colunasUpdate: ['codigo', 'nome', 'perfil_id', 'loja_id', 'pin_hash', 'cor', 'ativo', 'versao', 'excluido_em'] },
  { nome: 'usuario_permissoes', pk: ['usuario_id', 'permissao'], bools: ['concedida'], modo: 'mesclar', apagavel: true,
    onde: 'usuario_id IN (SELECT id FROM usuarios WHERE loja_id IS NOT NULL)' },
  { nome: 'produto_loja', pk: ['produto_id', 'loja_id'], versao: true, modo: 'ignorar' },
  { nome: 'caixa_sessoes', pk: ['id'], versao: true, modo: 'ignorar' },
  { nome: 'vendas', pk: ['id'], versao: true, modo: 'ignorar' },
  { nome: 'venda_itens', pk: ['id'], modo: 'ignorar' },
  { nome: 'venda_pagamentos', pk: ['id'], modo: 'ignorar' },
  { nome: 'caixa_movimentos', pk: ['id'], modo: 'ignorar' },
  { nome: 'estoque_movimentos', pk: ['id'], modo: 'ignorar' },
  { nome: 'lancamentos', pk: ['id'], versao: true, modo: 'ignorar' },
  // Só o histórico desta loja: a conta deste computador não pode gravar o de outras (ex.: criar a Loja 02 daqui).
  { nome: 'auditoria', pk: ['id'], modo: 'ignorar', onde: "loja_id = (SELECT valor FROM config WHERE chave = 'terminal_loja_id')" },
]

/** Tabelas acrescentadas depois da migração 7 (cada uma com a sua migração). */
export const TABELAS_SYNC_V8: TabelaSync[] = [
  { nome: 'clientes', pk: ['id'], bools: ['ativo'], versao: true, modo: 'ignorar' },
  { nome: 'cliente_lancamentos', pk: ['id'], modo: 'ignorar' },
]
export const TABELAS_SYNC_V9: TabelaSync[] = [
  { nome: 'promocoes', pk: ['id'], bools: ['ativo'], versao: true, modo: 'ignorar' },
]
export const TABELAS_SYNC_V10: TabelaSync[] = [
  { nome: 'contas_pagar', pk: ['id'], bools: [], versao: true, modo: 'ignorar' },
]
export const TABELAS_SYNC_V11: TabelaSync[] = [
  { nome: 'chat_mensagens', pk: ['id'], modo: 'ignorar' },
]
export const TABELAS_SYNC: TabelaSync[] = [...TABELAS_SYNC_V7, ...TABELAS_SYNC_V8, ...TABELAS_SYNC_V9, ...TABELAS_SYNC_V10, ...TABELAS_SYNC_V11]

const chave = (t: TabelaSync, quem: 'NEW' | 'OLD' | ''): string => t.pk.map((c) => (quem ? `${quem}.${c}` : c)).join(" || '|' || ")
const AGORA = "strftime('%Y-%m-%dT%H:%M:%fZ','now')"

/** SQL da migração local: colunas de controle, gatilhos que enfileiram cada alteração e a fila inicial dos dados que já existem. */
export function sqlSincronizacao(tabelas: TabelaSync[] = TABELAS_SYNC_V7, comColunas = true): string {
  const partes = comColunas ? ['ALTER TABLE sync_outbox ADD COLUMN tentativas INTEGER NOT NULL DEFAULT 0;', 'ALTER TABLE sync_outbox ADD COLUMN erro TEXT;'] : []
  for (const t of tabelas) {
    const ins = (quem: 'NEW' | 'OLD', op: string): string =>
      `INSERT INTO sync_outbox (entidade, entidade_id, operacao, payload, criado_em) VALUES ('${t.nome}', ${chave(t, quem)}, '${op}', '{}', ${AGORA});`
    partes.push(`CREATE TRIGGER sync_${t.nome}_i AFTER INSERT ON ${t.nome} BEGIN ${ins('NEW', 'i')} END;`)
    if (t.versao || t.modo === 'mesclar') {
      const de = t.colunasUpdate ? ` OF ${t.colunasUpdate.join(', ')}` : ''
      partes.push(`CREATE TRIGGER sync_${t.nome}_u AFTER UPDATE${de} ON ${t.nome} BEGIN ${ins('NEW', 'u')} END;`)
    }
    if (t.apagavel) partes.push(`CREATE TRIGGER sync_${t.nome}_d AFTER DELETE ON ${t.nome} BEGIN ${ins('OLD', 'd')} END;`)
    partes.push(`INSERT INTO sync_outbox (entidade, entidade_id, operacao, payload, criado_em) SELECT '${t.nome}', ${chave(t, '')}, 'i', '{}', ${AGORA} FROM ${t.nome};`)
  }
  return partes.join('\n')
}
