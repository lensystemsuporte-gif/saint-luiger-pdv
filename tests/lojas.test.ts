import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarLojas } from '../src/main/servicos/lojas'
import { hashPin } from '../src/core/pin'
import { novoId } from '../src/main/servicos/base'
import { bancoConfigurado, lojaPadrao } from './ajuda'

function amb() {
  const { db, relogio } = bancoConfigurado()
  const auth = criarAuth(db, relogio.agora)
  const lj = criarLojas(db, auth, relogio.agora)
  const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
  const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
  const gerente = (() => {
    const id = novoId(); const t = relogio.agora().toISOString()
    db.prepare('INSERT INTO usuarios (id, codigo, nome, perfil_id, loja_id, pin_hash, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?)').run(id, 30, 'Gi', 'gerente', lojaPadrao(db), hashPin('135790'), t, t)
    db.prepare("INSERT OR IGNORE INTO perfil_permissoes (perfil_id, permissao) VALUES ('gerente', 'lojas.gerenciar')").run()
    const x = auth.entrar(id, '135790'); if (!x.ok) throw new Error('x'); return x.sessao.token
  })()
  const base = { nome: 'Loja 01', endereco: 'Rua A', cidade: 'Praia Grande', uf: 'sp', cep: '11722010', telefone: '', metaMensalCentavos: 5_000_000, ativa: true }
  return { db, lj, adm: l.sessao.token, gerente, base, loja: lojaPadrao(db) }
}

describe('lojas e metas', () => {
  it('admin edita meta, cria loja nova com código sequencial e valida campos', () => {
    const a = amb()
    expect(a.lj.salvar(a.adm, { ...a.base, id: a.loja, nome: 'Loja 01 Centro' })).toMatchObject({ ok: true })
    const nova = a.lj.salvar(a.adm, { ...a.base, nome: 'Loja 02', cep: '11700-000' })
    expect(nova.ok).toBe(true)
    const lista = a.lj.listar(a.adm)
    expect(lista.map((l) => l.codigo)).toEqual(['01', '02'])
    expect(lista[0]).toMatchObject({ uf: 'SP', cep: '11722-010', metaMensalCentavos: 5_000_000 })
    expect(a.lj.salvar(a.adm, { ...a.base, nome: 'Loja 02' })).toMatchObject({ ok: false })
    expect(a.lj.salvar(a.adm, { ...a.base, nome: 'X', uf: 'SPP', cep: '1', metaMensalCentavos: -1 })).toMatchObject({ ok: false })
  })
  it('gerente só enxerga e edita a própria loja, não cria nem desativa', () => {
    const a = amb()
    a.lj.salvar(a.adm, { ...a.base, nome: 'Loja 02' })
    expect(a.lj.listar(a.gerente)).toHaveLength(1)
    expect(a.lj.salvar(a.gerente, { ...a.base, id: a.loja, metaMensalCentavos: 100 })).toMatchObject({ ok: true })
    expect(a.lj.salvar(a.gerente, { ...a.base, nome: 'Loja 09' })).toMatchObject({ ok: false })
    a.lj.salvar(a.gerente, { ...a.base, id: a.loja, ativa: false })
    expect(a.lj.listar(a.gerente)[0].ativa).toBe(true)
  })
  it('não desativa a loja do computador; meta do mês só existe com meta > 0', () => {
    const a = amb()
    expect(a.lj.salvar(a.adm, { ...a.base, id: a.loja, ativa: false })).toMatchObject({ ok: false })
    a.lj.salvar(a.adm, { ...a.base, id: a.loja })
    expect(a.lj.metaMes(a.adm)).toMatchObject({ metaCentavos: 5_000_000, vendidoCentavos: 0 })
    a.lj.salvar(a.adm, { ...a.base, id: a.loja, metaMensalCentavos: 0 })
    expect(a.lj.metaMes(a.adm)).toBeNull()
  })
})
