import type { Banco } from '../db/banco'
import type { Auth } from './auth'
import { novoId, type Relogio } from './base'

/** Itens do balcão (bola de sorvete e açaí): preço inicial; depois o dono pode mudar em Produtos. */
export const ITENS_BALCAO: { nome: string; preco: number }[] = [
  { nome: 'Bola de sorvete - 1 bola', preco: 600 },
  { nome: 'Bola de sorvete - 2 bolas', preco: 900 },
  { nome: 'Bola de sorvete - 3 bolas', preco: 1500 },
  { nome: 'Adicional na bola', preco: 100 },
  { nome: 'Açaí pequeno', preco: 1200 },
  { nome: 'Açaí médio', preco: 1800 },
  { nome: 'Açaí grande', preco: 3000 },
]

/** Garante que os produtos do balcão existem (cria os que faltam, sem código de barras). Devolve nome → id. */
export function criarBalcao(db: Banco, auth: Auth, agora: Relogio) {
  function garantir(token: string): Record<string, string> {
    auth.exigirPermissao(token, 'pdv.vender')
    const t = agora().toISOString()
    let cat = db.prepare("SELECT id FROM categorias WHERE nome = 'Balcão' AND excluido_em IS NULL").get() as { id: string } | undefined
    if (!cat) {
      const ordem = (db.prepare('SELECT COALESCE(MAX(ordem),0)+1 AS o FROM categorias').get() as { o: number }).o
      cat = { id: novoId() }
      db.prepare('INSERT INTO categorias (id, nome, preco_padrao_centavos, ordem, criado_em, atualizado_em) VALUES (?,?,?,?,?,?)').run(cat.id, 'Balcão', null, ordem, t, t)
    }
    const ids: Record<string, string> = {}
    for (const i of ITENS_BALCAO) {
      const p = db.prepare('SELECT id FROM produtos WHERE nome = ? AND excluido_em IS NULL').get(i.nome) as { id: string } | undefined
      if (p) { ids[i.nome] = p.id; continue }
      const id = novoId()
      db.prepare("INSERT INTO produtos (id, nome, categoria_id, unidade, preco_centavos, custo_centavos, fornecedor, ativo, criado_em, atualizado_em) VALUES (?,?,?,'UN',?,0,'',1,?,?)").run(id, i.nome, cat.id, i.preco, t, t)
      ids[i.nome] = id
    }
    return ids
  }
  return { garantir }
}
