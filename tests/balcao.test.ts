import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarBalcao, ITENS_BALCAO } from '../src/main/servicos/balcao'
import { criarCaixa } from '../src/main/servicos/caixa'
import { novoId } from '../src/main/servicos/base'
import { bancoConfigurado } from './ajuda'

describe('balcão (bola e açaí)', () => {
  it('cria os produtos uma só vez e permite vender', () => {
    const { db, relogio } = bancoConfigurado()
    const auth = criarAuth(db, relogio.agora)
    const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
    const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
    const t = l.sessao.token
    const b = criarBalcao(db, auth, relogio.agora)
    const ids = b.garantir(t)
    expect(Object.keys(ids)).toHaveLength(ITENS_BALCAO.length)
    expect(b.garantir(t)).toEqual(ids)
    expect((db.prepare("SELECT COUNT(*) AS n FROM produtos WHERE nome LIKE 'Açaí%'").get() as { n: number }).n).toBe(3)
    const caixa = criarCaixa(db, auth, relogio.agora); caixa.abrir(t, 0)
    const v = caixa.registrarVenda(t, { id: novoId(), itens: [{ produtoId: ids['Bola de sorvete - 2 bolas'], qtdMilli: 1000 }, { produtoId: ids['Adicional na bola'], qtdMilli: 2000 }], pagamentos: [{ forma: 'dinheiro', valorCentavos: 1100 }] })
    expect(v.totalCentavos).toBe(1100)
  })
})
