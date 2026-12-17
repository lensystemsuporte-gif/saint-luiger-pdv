import type { Banco } from '../db/banco'
import type { LojaDados, LojaLinha, MetaMes, ResultadoSalvar } from '../../shared/ipc'
import type { Auth } from './auth'
import { auditar, lerConfig, novoId, type Relogio } from './base'

/**
 * Lojas e metas. Administração vê e cria todas as lojas; gerente com "gerenciar lojas" só edita a própria
 * (e não a ativa/desativa). A meta mensal alimenta o cartão "Meta do mês" da página inicial.
 */
export function criarLojas(db: Banco, auth: Auth, agora: Relogio) {
  const lojaDoTerminal = (): string => lerConfig(db, 'terminal_loja_id') ?? ''

  function inicioFimMes(): { ini: string; fim: string; dias: number; dia: number } {
    const n = agora()
    return {
      ini: new Date(n.getFullYear(), n.getMonth(), 1).toISOString(),
      fim: new Date(n.getFullYear(), n.getMonth() + 1, 1).toISOString(),
      dias: new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate(),
      dia: n.getDate(),
    }
  }
  const vendidoNoMes = (lojaId: string): number => {
    const m = inicioFimMes()
    return (db.prepare("SELECT COALESCE(SUM(total_centavos),0) AS t FROM vendas WHERE loja_id = ? AND status = 'concluida' AND criada_em >= ? AND criada_em < ?").get(lojaId, m.ini, m.fim) as { t: number }).t
  }

  function listar(token: string): LojaLinha[] {
    const s = auth.exigirPermissao(token, 'lojas.gerenciar')
    const todas = s.permissoes.includes('todas_lojas')
    return (db.prepare('SELECT id, codigo, nome, endereco, cidade, uf, cep, telefone, meta_mensal_centavos AS meta, ativa FROM lojas WHERE excluido_em IS NULL ORDER BY codigo').all() as
      { id: string; codigo: string; nome: string; endereco: string; cidade: string; uf: string; cep: string; telefone: string; meta: number; ativa: number }[])
      .filter((l) => todas || l.id === s.usuario.lojaId)
      .map((l) => ({ id: l.id, codigo: l.codigo, nome: l.nome, endereco: l.endereco, cidade: l.cidade, uf: l.uf, cep: l.cep, telefone: l.telefone, metaMensalCentavos: l.meta, ativa: l.ativa === 1, vendidoMesCentavos: vendidoNoMes(l.id) }))
  }

  function salvar(token: string, d: LojaDados): ResultadoSalvar {
    const s = auth.exigirPermissao(token, 'lojas.gerenciar')
    const todas = s.permissoes.includes('todas_lojas')
    const erros: Record<string, string> = {}
    const nome = typeof d.nome === 'string' ? d.nome.trim() : ''
    if (nome.length < 2 || nome.length > 60) erros.nome = 'Informe o nome da loja.'
    const uf = typeof d.uf === 'string' ? d.uf.trim().toUpperCase() : ''
    if (uf && !/^[A-Z]{2}$/.test(uf)) erros.uf = 'UF com 2 letras (ex.: SP).'
    const cep = typeof d.cep === 'string' ? d.cep.replace(/\D/g, '') : ''
    if (cep && cep.length !== 8) erros.cep = 'CEP com 8 números.'
    if (!Number.isInteger(d.metaMensalCentavos) || d.metaMensalCentavos < 0 || d.metaMensalCentavos > 99_999_999_99) erros.meta = 'Meta inválida.'
    for (const k of ['endereco', 'cidade', 'telefone'] as const) if (typeof d[k] !== 'string' || d[k].length > 100) erros[k] = 'Texto muito longo.'
    const igual = db.prepare('SELECT id FROM lojas WHERE lower(nome) = lower(?) AND excluido_em IS NULL').get(nome) as { id: string } | undefined
    if (igual && igual.id !== d.id) erros.nome = 'Já existe uma loja com esse nome.'
    if (Object.keys(erros).length) return { ok: false, erros }
    const t = agora().toISOString()
    const cepFmt = cep ? `${cep.slice(0, 5)}-${cep.slice(5)}` : ''
    if (d.id) {
      if (!todas && d.id !== s.usuario.lojaId) return { ok: false, erros: { geral: 'Você só pode editar a sua própria loja.' } }
      const atual = db.prepare('SELECT ativa FROM lojas WHERE id = ? AND excluido_em IS NULL').get(d.id) as { ativa: number } | undefined
      if (!atual) return { ok: false, erros: { geral: 'Loja não encontrada.' } }
      const ativa = todas ? d.ativa : atual.ativa === 1
      if (!ativa && d.id === lojaDoTerminal()) return { ok: false, erros: { geral: 'Não dá para desativar a loja deste computador.' } }
      db.prepare('UPDATE lojas SET nome=?, endereco=?, cidade=?, uf=?, cep=?, telefone=?, meta_mensal_centavos=?, ativa=?, atualizado_em=?, versao=versao+1 WHERE id=?')
        .run(nome, d.endereco.trim(), d.cidade.trim(), uf, cepFmt, d.telefone.trim(), d.metaMensalCentavos, ativa ? 1 : 0, t, d.id)
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId: d.id, acao: 'LOJA_EDITADA', detalhe: `${nome} meta ${d.metaMensalCentavos}` })
      return { ok: true, id: d.id }
    }
    if (!todas) return { ok: false, erros: { geral: 'Só a administração cria lojas.' } }
    const n = (db.prepare("SELECT COALESCE(MAX(CAST(codigo AS INTEGER)), 0) + 1 AS n FROM lojas").get() as { n: number }).n
    const id = novoId()
    db.prepare('INSERT INTO lojas (id, codigo, nome, endereco, cidade, uf, cep, telefone, meta_mensal_centavos, ativa, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, String(n).padStart(2, '0'), nome, d.endereco.trim(), d.cidade.trim(), uf, cepFmt, d.telefone.trim(), d.metaMensalCentavos, d.ativa ? 1 : 0, t, t)
    auditar(db, agora, { usuarioId: s.usuario.id, lojaId: id, acao: 'LOJA_CRIADA', detalhe: nome })
    return { ok: true, id }
  }

  /** Meta da loja deste computador, para o cartão da página inicial. null = sem meta cadastrada. */
  function metaMes(token: string): MetaMes | null {
    auth.exigirPermissao(token, 'relatorios.ver')
    const id = lojaDoTerminal()
    const l = db.prepare('SELECT nome, meta_mensal_centavos AS meta FROM lojas WHERE id = ?').get(id) as { nome: string; meta: number } | undefined
    if (!l || l.meta <= 0) return null
    const m = inicioFimMes()
    return { lojaNome: l.nome, metaCentavos: l.meta, vendidoCentavos: vendidoNoMes(id), diasNoMes: m.dias, diaDoMes: m.dia }
  }

  return { listar, salvar, metaMes }
}
