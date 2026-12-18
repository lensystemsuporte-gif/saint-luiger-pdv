import { describe, expect, it } from 'vitest'
import { abrirEMigrar } from '../src/main/db/banco'
import { configuracaoInicial, precisaConfiguracaoInicial } from '../src/main/servicos/setup'
import { PERFIS_PADRAO } from '../src/shared/permissoes'
import { bancoConfigurado, criarRelogio, DADOS_VALIDOS } from './ajuda'

describe('configuração inicial', () => {
  it('banco novo precisa de configuração', () => {
    expect(precisaConfiguracaoInicial(abrirEMigrar(':memory:'))).toBe(true)
  })
  it('cria empresa, Loja 01, Terminal 1, quatro perfis e o administrador', () => {
    const { db } = bancoConfigurado()
    expect(precisaConfiguracaoInicial(db)).toBe(false)
    expect(db.prepare('SELECT razao, cnpj, uf, cep FROM empresa').get()).toEqual({
      razao: 'OLIMPIO E PONTE DISTRIBUIDORA LTDA', cnpj: '57.833.869/0001-34', uf: 'SP', cep: '11722-010',
    })
    expect(db.prepare('SELECT codigo, nome FROM lojas').get()).toEqual({ codigo: '01', nome: 'Praia Grande · Centro' })
    expect(db.prepare('SELECT numero FROM terminais').get()).toEqual({ numero: 1 })
    expect((db.prepare('SELECT id FROM perfis ORDER BY id').all() as { id: string }[]).map((p) => p.id)).toEqual(
      PERFIS_PADRAO.map((p) => p.id).sort(),
    )
    const admin = db.prepare('SELECT codigo, perfil_id, loja_id, pin_hash FROM usuarios').get() as Record<string, unknown>
    expect(admin).toMatchObject({ codigo: 1, perfil_id: 'admin', loja_id: null })
    expect(String(admin.pin_hash)).not.toContain('482915')
  })
  it('a segunda loja escolhe o seu número (02) na configuração', () => {
    const db = abrirEMigrar(':memory:')
    const r = configuracaoInicial(db, criarRelogio().agora, { ...DADOS_VALIDOS, lojaCodigo: '02', lojaNome: 'Itiberê da Cunha' })
    expect(r.ok).toBe(true)
    expect(db.prepare('SELECT codigo, nome FROM lojas').get()).toEqual({ codigo: '02', nome: 'Itiberê da Cunha' })
    expect(configuracaoInicial(abrirEMigrar(':memory:'), criarRelogio().agora, { ...DADOS_VALIDOS, lojaCodigo: '2' }).ok).toBe(false)
  })
  it('grava o evento na auditoria', () => {
    const { db } = bancoConfigurado()
    expect(db.prepare("SELECT acao FROM auditoria WHERE acao='SETUP_INICIAL'").get()).toBeTruthy()
  })
  it('só funciona uma vez', () => {
    const { db, relogio } = bancoConfigurado()
    const r = configuracaoInicial(db, relogio.agora, DADOS_VALIDOS)
    expect(r).toEqual({ ok: false, erros: { geral: 'O sistema já foi configurado.' } })
    expect(db.prepare('SELECT COUNT(*) AS n FROM usuarios').get()).toEqual({ n: 1 })
  })
  it('recusa dados inválidos e não grava nada', () => {
    const relogio = criarRelogio()
    const db = abrirEMigrar(':memory:', relogio.agora)
    const r = configuracaoInicial(db, relogio.agora, {
      ...DADOS_VALIDOS,
      empresa: { ...DADOS_VALIDOS.empresa, cnpj: '11.111.111/1111-11', uf: 'SPX' },
      adminNome: '',
      adminPin: '1234',
    })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(Object.keys(r.erros).sort()).toEqual(['adminNome', 'adminPin', 'cnpj', 'uf'])
    expect(db.prepare('SELECT COUNT(*) AS n FROM empresa').get()).toEqual({ n: 0 })
  })
})
