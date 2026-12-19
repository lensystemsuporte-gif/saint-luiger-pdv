import { semearCategorias } from './produtos'
import type { Banco } from '../db/banco'
import { transacao } from '../db/banco'
import { cnpjValido, formatarCnpj, formatarCep, soDigitos } from '../../core/documentos'
import { hashPin, validarPin } from '../../core/pin'
import type { DadosConfiguracaoInicial, ResultadoConfiguracao } from '../../shared/ipc'
import { auditar, gravarConfig, novoId, type Relogio } from './base'
import { criarPerfisPadrao } from './permissoes'

export function precisaConfiguracaoInicial(db: Banco): boolean {
  const r = db.prepare('SELECT COUNT(*) AS n FROM usuarios').get() as { n: number }
  return r.n === 0
}

export function validarConfiguracao(d: DadosConfiguracaoInicial): Record<string, string> {
  const erros: Record<string, string> = {}
  const e = d.empresa
  if (e.razao.trim().length < 3) erros.razao = 'Informe a razão social.'
  if (e.fantasia.trim().length < 2) erros.fantasia = 'Informe o nome fantasia.'
  if (!cnpjValido(e.cnpj)) erros.cnpj = 'CNPJ inválido. Confira os números.'
  if (!/^[A-Za-z]{2}$/.test(e.uf.trim())) erros.uf = 'Use a sigla do estado (ex.: SP).'
  if (e.cep.trim() && soDigitos(e.cep).length !== 8) erros.cep = 'CEP deve ter 8 números.'
  if (d.lojaCodigo !== undefined && !/^\d{2}$/.test(d.lojaCodigo)) erros.lojaCodigo = 'Use 2 números (01, 02, 03…).'
  if (d.lojaNome.trim().length < 2) erros.lojaNome = 'Dê um nome para a primeira loja.'
  if (d.adminNome.trim().length < 2) erros.adminNome = 'Informe o nome do administrador.'
  const erroPin = validarPin(d.adminPin, 'admin')
  if (erroPin) erros.adminPin = erroPin
  return erros
}

/**
 * Primeira execução: cria empresa, perfis, Loja 01, Terminal 1 e o administrador.
 * Só funciona uma vez: depois que existe qualquer usuário, é recusada.
 */
export function configuracaoInicial(db: Banco, agora: Relogio, d: DadosConfiguracaoInicial): ResultadoConfiguracao {
  if (!precisaConfiguracaoInicial(db)) return { ok: false, erros: { geral: 'O sistema já foi configurado.' } }
  const erros = validarConfiguracao(d)
  if (Object.keys(erros).length) return { ok: false, erros }

  const t = agora().toISOString()
  const lojaId = novoId()
  const terminalId = novoId()
  const adminId = novoId()
  transacao(db, () => {
    const e = d.empresa
    db.prepare(
      `INSERT INTO empresa (id, razao, fantasia, cnpj, ie, endereco, cidade, uf, cep, telefone, criado_em, atualizado_em, versao)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    ).run(
      novoId(), e.razao.trim(), e.fantasia.trim(), formatarCnpj(e.cnpj), e.ie.trim(), e.endereco.trim(),
      e.cidade.trim(), e.uf.trim().toUpperCase(), formatarCep(e.cep), e.telefone.trim(), t, t,
    )
    criarPerfisPadrao(db, agora)
    db.prepare(
      `INSERT INTO lojas (id, codigo, nome, endereco, cidade, uf, cep, telefone, criado_em, atualizado_em, versao)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    ).run(lojaId, d.lojaCodigo ?? '01', d.lojaNome.trim(), e.endereco.trim(), e.cidade.trim(), e.uf.trim().toUpperCase(), formatarCep(e.cep), e.telefone.trim(), t, t)
    db.prepare(
      `INSERT INTO terminais (id, loja_id, numero, nome, criado_em, atualizado_em, versao) VALUES (?, ?, 1, 'Caixa 1', ?, ?, 1)`,
    ).run(terminalId, lojaId, t, t)
    // Este computador é o Terminal 1 da loja escolhida (01 por padrão).
    gravarConfig(db, 'terminal_id', terminalId, agora)
    gravarConfig(db, 'terminal_loja_id', lojaId, agora)
    db.prepare(
      `INSERT INTO usuarios (id, codigo, nome, perfil_id, loja_id, pin_hash, cor, criado_em, atualizado_em, versao)
       VALUES (?, 1, ?, 'admin', NULL, ?, '#1E2A6E', ?, ?, 1)`,
    ).run(adminId, d.adminNome.trim(), hashPin(d.adminPin), t, t)
    auditar(db, agora, { usuarioId: adminId, lojaId, terminalId, acao: 'SETUP_INICIAL', detalhe: `Empresa ${e.fantasia.trim()}` })
  })
  semearCategorias(db, agora)
  return { ok: true }
}
