import type { Banco } from '../db/banco'
import { transacao } from '../db/banco'
import { hashPin, validarPin } from '../../core/pin'
import { PERFIS_PIN_FORTE, TODAS_PERMISSOES } from '../../shared/permissoes'
import type { FuncionarioDados, FuncionarioLinha, PerfilLinha, ResultadoSalvar } from '../../shared/ipc'
import type { Auth } from './auth'
import { permissoesDoUsuario } from './permissoes'
import { auditar, ErroNegocio, novoId, type Relogio } from './base'

const CORES = ['#C8202F', '#1FA2D6', '#17845A', '#7C4DBA', '#E0A800', '#0F6E95', '#1E2A6E']

interface Linha {
  id: string; codigo: number; nome: string; perfil_id: string; perfil_nome: string; loja_id: string | null; loja_nome: string | null
  cor: string; ativo: number; bloqueado_ate: string | null; ultimo_acesso: string | null
}

/**
 * Cadastro de funcionários e perfis de acesso.
 * Regras de segurança: gerente só mexe na própria loja e nunca cria ou edita administrador;
 * ninguém desativa ou rebaixa a si mesmo; sempre sobra pelo menos um administrador ativo;
 * trocar PIN encerra as sessões abertas da pessoa; o PIN nunca vai para a auditoria.
 */
export function criarFuncionarios(db: Banco, auth: Auth, agora: Relogio) {
  const ehAdmin = (permissoes: string[]): boolean => permissoes.includes('todas_lojas')

  function linhaDe(id: string): Linha | undefined {
    return db
      .prepare(
        `SELECT u.id, u.codigo, u.nome, u.perfil_id, p.nome AS perfil_nome, u.loja_id, l.nome AS loja_nome, u.cor, u.ativo, u.bloqueado_ate, u.ultimo_acesso
         FROM usuarios u JOIN perfis p ON p.id = u.perfil_id LEFT JOIN lojas l ON l.id = u.loja_id
         WHERE u.id = ? AND u.excluido_em IS NULL`,
      )
      .get(id) as Linha | undefined
  }

  /** O gerente só pode gerenciar quem é da loja dele. */
  function conferirAlcance(sessao: { permissoes: string[]; usuario: { lojaId: string | null } }, alvo: { perfilId: string; lojaId: string | null }): void {
    if (ehAdmin(sessao.permissoes)) return
    if (alvo.perfilId === 'admin') throw new ErroNegocio('Só um administrador mexe em contas de administrador.')
    if (alvo.lojaId === null || alvo.lojaId !== sessao.usuario.lojaId) throw new ErroNegocio('Você só gerencia funcionários da sua loja.')
  }

  const adminsAtivos = (): number => (db.prepare("SELECT COUNT(*) AS n FROM usuarios WHERE perfil_id = 'admin' AND ativo = 1 AND excluido_em IS NULL").get() as { n: number }).n

  function listar(token: string): FuncionarioLinha[] {
    const s = auth.exigirPermissao(token, 'funcionarios.gerenciar')
    const todas = ehAdmin(s.permissoes)
    const linhas = db
      .prepare(
        `SELECT u.id, u.codigo, u.nome, u.perfil_id, p.nome AS perfil_nome, u.loja_id, l.nome AS loja_nome, u.cor, u.ativo, u.bloqueado_ate, u.ultimo_acesso
         FROM usuarios u JOIN perfis p ON p.id = u.perfil_id LEFT JOIN lojas l ON l.id = u.loja_id
         WHERE u.excluido_em IS NULL ${todas ? '' : 'AND u.loja_id = ?'} ORDER BY u.ativo DESC, u.codigo`,
      )
      .all(...(todas ? [] : [s.usuario.lojaId])) as unknown as Linha[]
    const agoraIso = agora().toISOString()
    return linhas.map((u) => ({
      id: u.id, codigo: u.codigo, nome: u.nome, perfilId: u.perfil_id, perfilNome: u.perfil_nome, lojaId: u.loja_id, lojaNome: u.loja_nome,
      cor: u.cor, ativo: u.ativo === 1, bloqueadoAte: u.bloqueado_ate && u.bloqueado_ate > agoraIso ? u.bloqueado_ate : null, ultimoAcesso: u.ultimo_acesso,
    }))
  }

  function salvar(token: string, d: FuncionarioDados): ResultadoSalvar {
    const s = auth.exigirPermissao(token, 'funcionarios.gerenciar')
    const erros: Record<string, string> = {}
    const nome = String(d.nome ?? '').trim()
    if (nome.length < 2) erros.nome = 'Informe o nome do funcionário.'
    if (!db.prepare('SELECT 1 AS x FROM perfis WHERE id = ?').get(d.perfilId)) erros.perfilId = 'Escolha o perfil de acesso.'
    if (d.lojaId && !db.prepare('SELECT 1 AS x FROM lojas WHERE id = ? AND excluido_em IS NULL').get(d.lojaId)) erros.lojaId = 'Loja inexistente.'
    if (d.perfilId !== 'admin' && d.lojaId === null && !ehAdmin(s.permissoes)) erros.lojaId = 'Escolha a loja.'
    if (Object.keys(erros).length) return { ok: false, erros }
    conferirAlcance(s, { perfilId: d.perfilId, lojaId: d.lojaId })
    const pin = d.pin?.trim() ? d.pin.trim() : null
    const t = agora().toISOString()

    if (!d.id) {
      if (!pin) return { ok: false, erros: { pin: 'Defina um PIN para o funcionário.' } }
      const e = validarPin(pin, d.perfilId)
      if (e) return { ok: false, erros: { pin: e } }
      const id = novoId()
      transacao(db, () => {
        const codigo = (db.prepare('SELECT COALESCE(MAX(codigo), 0) + 1 AS c FROM usuarios').get() as { c: number }).c
        db.prepare(`INSERT INTO usuarios (id, codigo, nome, perfil_id, loja_id, pin_hash, cor, criado_em, atualizado_em, versao) VALUES (?,?,?,?,?,?,?,?,?,1)`)
          .run(id, codigo, nome, d.perfilId, d.lojaId, hashPin(pin), CORES[codigo % CORES.length], t, t)
        auditar(db, agora, { usuarioId: s.usuario.id, lojaId: d.lojaId, acao: 'USUARIO_CRIADO', detalhe: `${nome} (${d.perfilId})` })
      })
      return { ok: true, id }
    }

    const idAlvo = d.id
    const atual = linhaDe(idAlvo)
    if (!atual) throw new ErroNegocio('Funcionário não encontrado.')
    conferirAlcance(s, { perfilId: atual.perfil_id, lojaId: atual.loja_id })
    const mudouPerfil = atual.perfil_id !== d.perfilId
    if (d.id === s.usuario.id && mudouPerfil) throw new ErroNegocio('Você não pode mudar o seu próprio perfil.')
    if (atual.perfil_id === 'admin' && mudouPerfil && atual.ativo && adminsAtivos() <= 1) throw new ErroNegocio('É preciso manter pelo menos um administrador ativo.')
    const ficaForte = PERFIS_PIN_FORTE.includes(d.perfilId) && !PERFIS_PIN_FORTE.includes(atual.perfil_id)
    if (ficaForte && !pin) return { ok: false, erros: { pin: 'Este perfil exige um novo PIN com pelo menos 6 números.' } }
    if (pin) {
      const e = validarPin(pin, d.perfilId)
      if (e) return { ok: false, erros: { pin: e } }
    }
    transacao(db, () => {
      db.prepare('UPDATE usuarios SET nome = ?, perfil_id = ?, loja_id = ?, atualizado_em = ?, versao = versao + 1 WHERE id = ?').run(nome, d.perfilId, d.lojaId, t, idAlvo)
      const mudancas: string[] = []
      if (atual.nome !== nome) mudancas.push('nome')
      if (mudouPerfil) mudancas.push(`perfil ${atual.perfil_id}→${d.perfilId}`)
      if (atual.loja_id !== d.lojaId) mudancas.push('loja')
      if (mudancas.length) auditar(db, agora, { usuarioId: s.usuario.id, lojaId: d.lojaId, acao: 'USUARIO_EDITADO', detalhe: `${atual.nome}: ${mudancas.join(', ')}` })
      if (pin) {
        db.prepare('UPDATE usuarios SET pin_hash = ?, falhas = 0, bloqueado_ate = NULL WHERE id = ?').run(hashPin(pin), idAlvo)
        db.prepare('UPDATE sessoes SET encerrada_em = ? WHERE usuario_id = ? AND encerrada_em IS NULL').run(t, idAlvo)
        auditar(db, agora, { usuarioId: s.usuario.id, lojaId: d.lojaId, acao: 'USUARIO_PIN_REDEFINIDO', detalhe: atual.nome })
      }
      // Perfil mudou: as permissões novas valem na próxima chamada; a tela se atualiza no próximo login.
      if (mudouPerfil) db.prepare('UPDATE sessoes SET encerrada_em = ? WHERE usuario_id = ? AND encerrada_em IS NULL').run(t, idAlvo)
    })
    return { ok: true, id: idAlvo }
  }

  function ativar(token: string, id: string, ativo: boolean): void {
    const s = auth.exigirPermissao(token, 'funcionarios.gerenciar')
    const alvo = linhaDe(id)
    if (!alvo) throw new ErroNegocio('Funcionário não encontrado.')
    conferirAlcance(s, { perfilId: alvo.perfil_id, lojaId: alvo.loja_id })
    if (!ativo) {
      if (id === s.usuario.id) throw new ErroNegocio('Você não pode desativar a sua própria conta.')
      if (alvo.perfil_id === 'admin' && alvo.ativo && adminsAtivos() <= 1) throw new ErroNegocio('É preciso manter pelo menos um administrador ativo.')
    }
    const t = agora().toISOString()
    transacao(db, () => {
      db.prepare('UPDATE usuarios SET ativo = ?, falhas = 0, bloqueado_ate = NULL, atualizado_em = ?, versao = versao + 1 WHERE id = ?').run(ativo ? 1 : 0, t, id)
      if (!ativo) db.prepare('UPDATE sessoes SET encerrada_em = ? WHERE usuario_id = ? AND encerrada_em IS NULL').run(t, id)
      auditar(db, agora, { usuarioId: s.usuario.id, lojaId: alvo.loja_id, acao: ativo ? 'USUARIO_REATIVADO' : 'USUARIO_DESATIVADO', detalhe: alvo.nome })
    })
  }

  function listarPerfis(token: string): PerfilLinha[] {
    auth.exigirPermissao(token, 'funcionarios.gerenciar')
    const perfis = db.prepare('SELECT id, nome, sistema FROM perfis ORDER BY CASE id WHEN \'admin\' THEN 0 WHEN \'gerente\' THEN 1 WHEN \'operador\' THEN 2 WHEN \'estoquista\' THEN 3 ELSE 4 END, nome').all() as { id: string; nome: string; sistema: number }[]
    return perfis.map((p) => ({
      id: p.id, nome: p.nome, sistema: p.sistema === 1,
      permissoes: (db.prepare('SELECT permissao FROM perfil_permissoes WHERE perfil_id = ? ORDER BY permissao').all(p.id) as { permissao: string }[]).map((r) => r.permissao),
      funcionarios: (db.prepare('SELECT COUNT(*) AS n FROM usuarios WHERE perfil_id = ? AND ativo = 1 AND excluido_em IS NULL').get(p.id) as { n: number }).n,
    }))
  }

  /** Só o administrador edita permissões. O perfil Administrador é fixo: sempre tem tudo. */
  function salvarPerfil(token: string, perfilId: string, permissoes: string[]): void {
    const s = auth.exigirPermissao(token, 'permissoes.gerenciar')
    if (perfilId === 'admin') throw new ErroNegocio('O perfil Administrador sempre tem todas as permissões.')
    const perfil = db.prepare('SELECT nome FROM perfis WHERE id = ?').get(perfilId) as { nome: string } | undefined
    if (!perfil) throw new ErroNegocio('Perfil não encontrado.')
    const novas = new Set(permissoes.filter((p) => TODAS_PERMISSOES.includes(p)))
    const antes = new Set((db.prepare('SELECT permissao FROM perfil_permissoes WHERE perfil_id = ?').all(perfilId) as { permissao: string }[]).map((r) => r.permissao))
    const ganhou = [...novas].filter((p) => !antes.has(p))
    const perdeu = [...antes].filter((p) => !novas.has(p))
    if (!ganhou.length && !perdeu.length) return
    transacao(db, () => {
      db.prepare('DELETE FROM perfil_permissoes WHERE perfil_id = ?').run(perfilId)
      const ins = db.prepare('INSERT INTO perfil_permissoes (perfil_id, permissao) VALUES (?, ?)')
      for (const p of novas) ins.run(perfilId, p)
      db.prepare('UPDATE perfis SET atualizado_em = ?, versao = versao + 1 WHERE id = ?').run(agora().toISOString(), perfilId)
      auditar(db, agora, { usuarioId: s.usuario.id, acao: 'PERMISSOES_ALTERADAS', detalhe: `${perfil.nome}: +[${ganhou.join(', ')}] −[${perdeu.join(', ')}]` })
    })
  }

  /** Permissões que o funcionário realmente tem (perfil + ajustes individuais). */
  function permissoesDe(token: string, id: string): string[] {
    auth.exigirPermissao(token, 'permissoes.gerenciar')
    return permissoesDoUsuario(db, id)
  }

  /** O dono marca o que o funcionário pode e não pode; guardamos só a diferença em relação ao perfil. */
  function salvarPermissoes(token: string, id: string, marcadas: string[]): void {
    const s = auth.exigirPermissao(token, 'permissoes.gerenciar')
    const u = db.prepare('SELECT nome, perfil_id FROM usuarios WHERE id = ?').get(id) as { nome: string; perfil_id: string } | undefined
    if (!u) throw new ErroNegocio('Funcionário não encontrado.')
    if (u.perfil_id === 'admin') throw new ErroNegocio('O Administrador sempre tem todas as permissões.')
    if (id === s.usuario.id) throw new ErroNegocio('Você não pode mudar as suas próprias permissões.')
    const quer = new Set(marcadas.filter((p) => TODAS_PERMISSOES.includes(p)))
    const doPerfil = new Set((db.prepare('SELECT permissao FROM perfil_permissoes WHERE perfil_id = ?').all(u.perfil_id) as { permissao: string }[]).map((r) => r.permissao))
    const antes = new Set(permissoesDoUsuario(db, id))
    const ganhou = [...quer].filter((p) => !antes.has(p))
    const perdeu = [...antes].filter((p) => !quer.has(p))
    transacao(db, () => {
      db.prepare('DELETE FROM usuario_permissoes WHERE usuario_id = ?').run(id)
      const ins = db.prepare('INSERT INTO usuario_permissoes (usuario_id, permissao, concedida) VALUES (?,?,?)')
      for (const p of quer) if (!doPerfil.has(p)) ins.run(id, p, 1)
      for (const p of doPerfil) if (!quer.has(p)) ins.run(id, p, 0)
    })
    if (ganhou.length || perdeu.length) auditar(db, agora, { usuarioId: s.usuario.id, acao: 'PERMISSOES_ALTERADAS', detalhe: `${u.nome}: +[${ganhou.join(', ')}] −[${perdeu.join(', ')}]` })
  }

  return { listar, salvar, ativar, listarPerfis, salvarPerfil, permissoesDe, salvarPermissoes }
}
