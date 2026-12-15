import type { Banco } from './db/banco'
import type { Canais, Canal, EstadoApp } from '../shared/ipc'
import { CANAIS } from '../shared/ipc'
import { criarAuth } from './servicos/auth'
import { ErroNegocio, lerConfig, type Relogio } from './servicos/base'
import { criarAtualizacao, type Atualizacao } from './servicos/atualizacao'
import { criarCaixa } from './servicos/caixa'
import { criarEstoque } from './servicos/estoque'
import { criarProdutos } from './servicos/produtos'
import { configuracaoInicial, precisaConfiguracaoInicial } from './servicos/setup'

export type Handlers = { [K in Canal]: (...args: Canais[K]['args']) => Canais[K]['ret'] }

const texto = (v: unknown, nome: string): string => {
  if (typeof v !== 'string') throw new Error(`Argumento inválido: ${nome}`)
  return v
}

/** Toda a lógica que a tela pode pedir. Funções puras sobre o banco: testáveis sem abrir janela. */
export function criarHandlers(db: Banco, versao: string, agora: Relogio = () => new Date(), atualizacao: Atualizacao = criarAtualizacao(null)): Handlers {
  const auth = criarAuth(db, agora)
  const produtos = criarProdutos(db, auth, agora)
  const caixa = criarCaixa(db, auth, agora)
  const estoque = criarEstoque(db, auth, agora)
  return {
    'app:estado': (): EstadoApp => {
      const empresa = db.prepare('SELECT fantasia, razao, cnpj FROM empresa LIMIT 1').get() as EstadoApp['empresa'] | undefined
      const lojaId = lerConfig(db, 'terminal_loja_id')
      const loja = lojaId ? (db.prepare('SELECT id, codigo, nome FROM lojas WHERE id = ?').get(lojaId) as EstadoApp['loja'] | undefined) : undefined
      const termId = lerConfig(db, 'terminal_id')
      const term = termId ? (db.prepare('SELECT id, numero FROM terminais WHERE id = ?').get(termId) as EstadoApp['terminal'] | undefined) : undefined
      return {
        versao,
        configurado: !precisaConfiguracaoInicial(db),
        empresa: empresa ?? null,
        loja: loja ?? null,
        terminal: term ?? null,
      }
    },
    'setup:concluir': (dados) => configuracaoInicial(db, agora, dados),
    'login:usuarios': () => auth.listarUsuariosLogin(),
    'login:entrar': (usuarioId, pin) => auth.entrar(texto(usuarioId, 'usuarioId'), texto(pin, 'pin')),
    'sessao:atual': (token) => auth.sessaoAtual(texto(token, 'token')),
    'sessao:sair': (token) => auth.sair(texto(token, 'token')),
    'produtos:listar': (token, filtro) => produtos.listar(texto(token, 'token'), filtro ?? {}),
    'produtos:salvar': (token, dados) => produtos.salvar(texto(token, 'token'), dados),
    'produtos:excluir': (token, id) => produtos.excluir(texto(token, 'token'), texto(id, 'id')),
    'produtos:por-codigo': (token, codigo) => produtos.porCodigo(texto(token, 'token'), texto(codigo, 'codigo')),
    'categorias:listar': (token) => produtos.listarCategorias(texto(token, 'token')),
    'categorias:salvar': (token, dados) => produtos.salvarCategoria(texto(token, 'token'), dados),
    'categorias:excluir': (token, id) => produtos.excluirCategoria(texto(token, 'token'), texto(id, 'id')),
    'caixa:atual': (token) => caixa.atual(texto(token, 'token')),
    'caixa:abrir': (token, valor) => caixa.abrir(texto(token, 'token'), valor),
    'caixa:resumo': (token) => caixa.resumo(texto(token, 'token')),
    'caixa:fechar': (token, contado) => caixa.fechar(texto(token, 'token'), contado),
    'vendas:registrar': (token, venda) => caixa.registrarVenda(texto(token, 'token'), venda),
    'estoque:saldos': (token) => estoque.saldos(texto(token, 'token')),
    'estoque:movimentar': (token, d) => estoque.movimentar(texto(token, 'token'), d),
    'estoque:ajustar': (token, d) => estoque.ajustar(texto(token, 'token'), d),
    'estoque:minimo': (token, id, min) => estoque.minimo(texto(token, 'token'), texto(id, 'id'), min),
    'estoque:historico': (token, id) => estoque.historico(texto(token, 'token'), texto(id, 'id')),
    'vendas:caixa': (token) => caixa.vendasDoCaixa(texto(token, 'token')),
    'vendas:cancelar': (token, d) => caixa.cancelarVenda(texto(token, 'token'), d),
    'caixa:movimento': (token, d) => caixa.movimento(texto(token, 'token'), d),
    'autorizacao:necessaria': (token, p) => caixa.precisaAutorizacao(texto(token, 'token'), texto(p, 'permissao')),
    'atualizacao:estado': () => atualizacao.estado(),
    // Reiniciar o programa só com alguém logado: evita que qualquer coisa derrube o caixa.
    'atualizacao:instalar': (token) => (auth.sessaoAtual(texto(token, 'token')) ? atualizacao.instalar() : false),
  }
}

interface IpcMainLike {
  handle(canal: string, fn: (evento: unknown, ...args: unknown[]) => unknown): void
}

/** Liga os handlers ao Electron. Canal desconhecido não existe; erro interno nunca vaza detalhes para a tela. */
export function registrarIpc(ipcMain: IpcMainLike, handlers: Handlers): void {
  for (const canal of CANAIS) {
    ipcMain.handle(canal, (_e, ...args) => {
      try {
        return (handlers[canal] as (...a: unknown[]) => unknown)(...args)
      } catch (erro) {
        if (erro instanceof ErroNegocio) throw erro
        console.error(`[ipc:${canal}]`, erro)
        throw new Error('Não foi possível concluir a operação. Tente novamente.')
      }
    })
  }
}
