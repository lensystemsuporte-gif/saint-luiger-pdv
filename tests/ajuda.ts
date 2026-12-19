import { abrirEMigrar, type Banco } from '../src/main/db/banco'
import { configuracaoInicial } from '../src/main/servicos/setup'
import type { DadosConfiguracaoInicial } from '../src/shared/ipc'

/** Relógio de mentira que a gente avança à mão. */
export function criarRelogio(inicio = '2026-12-14T15:00:00.000Z') {
  let t = new Date(inicio).getTime()
  return { agora: () => new Date(t), avancar: (ms: number) => (t += ms) }
}

export const DADOS_VALIDOS: DadosConfiguracaoInicial = {
  empresa: {
    razao: 'OLIMPIO E PONTE DISTRIBUIDORA LTDA',
    fantasia: 'Sorvetes Saint Luiger',
    cnpj: '57.833.869/0001-34',
    ie: '',
    endereco: 'Rua Ernesto José Guerra, 3440',
    cidade: 'Praia Grande',
    uf: 'SP',
    cep: '11722-010',
    telefone: '',
  },
  lojaNome: 'Praia Grande · Centro',
  adminNome: 'Administrador',
  adminPin: '482915',
}

export function bancoConfigurado(inicio?: string): { db: Banco; relogio: ReturnType<typeof criarRelogio> } {
  const relogio = criarRelogio(inicio)
  const db = abrirEMigrar(':memory:', relogio.agora)
  const r = configuracaoInicial(db, relogio.agora, DADOS_VALIDOS)
  if (!r.ok) throw new Error('setup falhou: ' + JSON.stringify(r.erros))
  limparCatalogoInicial(db)
  return { db, relogio }
}

/** Os testes partem de catálogo vazio: tira os produtos que a migração 13 já cria (fica só o "Item avulso", que é escondido). */
export function limparCatalogoInicial(db: Banco): void {
  db.exec(`DELETE FROM produtos WHERE id LIKE '5a1e0000-%' AND id <> '5a1e0000-0000-4000-8000-0000000a0001';
    DELETE FROM categorias WHERE id LIKE '5a1e0000-%';
    DELETE FROM sync_outbox WHERE entidade IN ('produtos', 'categorias');`)
}

export const lojaPadrao = (db: Banco): string => (db.prepare('SELECT id FROM lojas LIMIT 1').get() as { id: string }).id
export const usuarioPorCodigo = (db: Banco, codigo: number): string =>
  (db.prepare('SELECT id FROM usuarios WHERE codigo = ?').get(codigo) as { id: string }).id
