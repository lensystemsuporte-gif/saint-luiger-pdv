import type { Banco } from './db/banco'
import type { Canais, Canal, EstadoApp } from '../shared/ipc'
import { CANAIS } from '../shared/ipc'
import { criarAuth } from './servicos/auth'
import { ErroNegocio, gravarConfig, lerConfig, type Relogio } from './servicos/base'
import { criarAtualizacao, type Atualizacao } from './servicos/atualizacao'
import { criarBackup, definirPastaExtra, listarBackups, pastaBackups, prepararRestauracao } from './servicos/backup'
import { criarCaixa } from './servicos/caixa'
import { criarEstoque } from './servicos/estoque'
import { criarFechamentos, type Impressora } from './servicos/fechamentos'
import { criarFuncionarios } from './servicos/funcionarios'
import { criarProdutos } from './servicos/produtos'
import { criarGestao } from './servicos/gestao'
import { criarClientes } from './servicos/clientes'
import { criarPromocoes } from './servicos/promocoes'
import { criarChat } from './servicos/chat'
import { criarIA } from './servicos/ia'
import { criarZerar } from './servicos/zerar'
import { criarBalcao } from './servicos/balcao'
import { criarContasPagar } from './servicos/contas-pagar'
import { criarLojas } from './servicos/lojas'
import { criarNuvem, type OpcoesNuvem } from './servicos/nuvem'
import { criarSincronizacao } from './servicos/sincronizacao'
import { configuracaoInicial, precisaConfiguracaoInicial } from './servicos/setup'

export type Handlers = { [K in Canal]: (...args: Canais[K]['args']) => Canais[K]['ret'] }

const texto = (v: unknown, nome: string): string => {
  if (typeof v !== 'string') throw new Error(`Argumento inválido: ${nome}`)
  return v
}

/** Toda a lógica que a tela pode pedir. Funções puras sobre o banco: testáveis sem abrir janela. */
export interface OpcoesHandlers {
  /** Pasta de dados do programa (onde ficam banco e backups). Sem ela, backup fica desligado. */
  pastaDados?: string
  /** Abre a janela do Windows para escolher uma pasta. */
  escolherPasta?: () => Promise<string | null>
  /** Reinicia o programa (usado ao restaurar um backup). */
  reiniciar?: () => void
  log?: (linha: string) => void
  /** Impressora do Windows. Sem ela (testes), imprimir devolve um erro claro. */
  impressora?: Impressora
  /** Conexão com o Supabase (HTTP e cofre da senha). Sem ela (testes), a tela Nuvem fica inativa. */
  nuvem?: OpcoesNuvem
}

export function criarHandlers(db: Banco, versao: string, agora: Relogio = () => new Date(), atualizacao: Atualizacao = criarAtualizacao(null), opcoes: OpcoesHandlers = {}): Handlers {
  const pastaDados = (): string => {
    if (!opcoes.pastaDados) throw new ErroNegocio('Backup não está disponível neste modo.')
    return opcoes.pastaDados
  }
  const auth = criarAuth(db, agora)
  const produtos = criarProdutos(db, auth, agora)
  const gestao = criarGestao(db, auth, agora)
  const clientes = criarClientes(db, auth, agora)
  const promocoes = criarPromocoes(db, auth, agora)
  const contas = criarContasPagar(db, auth, agora)
  const balcao = criarBalcao(db, auth, agora)
  const chat = criarChat(db, auth, agora)
  const zerarSis = criarZerar(db, auth, agora, async () => {
    // Sem nuvem configurada (só este computador): não há o que conferir.
    if (!opcoes.nuvem || !lerConfig(db, 'nuvem_email')) return 0
    const tk = await nuvem.acessoAtual()
    if (!tk) return null
    let total = 0
    for (const t of ['vendas', 'caixa_sessoes']) {
      try {
        const r = await opcoes.nuvem.http(`${opcoes.nuvem.url}/rest/v1/${t}?select=id&limit=1`, { method: 'GET', headers: { apikey: opcoes.nuvem.chavePublica, Authorization: `Bearer ${tk}` } })
        if (r.status < 200 || r.status >= 300) return null
        total += ((await r.json()) as unknown[]).length
      } catch { return null }
    }
    return total
  }, () => { criarBackup(db, pastaDados(), agora, 'manual') })
  const lojas = criarLojas(db, auth, agora)
  const semNuvem: OpcoesNuvem = { http: async () => { throw new Error('offline') }, cofre: { disponivel: () => false, cifrar: (t) => t, decifrar: (t) => t }, url: '', chavePublica: '' }
  const nuvem = criarNuvem(db, auth, agora, opcoes.nuvem ?? semNuvem)
  const sync = criarSincronizacao(db, nuvem.acessoAtual, agora, opcoes.nuvem ?? semNuvem, versao)
  if (opcoes.nuvem) {
    // Envio automático: a cada 20 segundos, se este computador estiver conectado. Falha nunca derruba o caixa.
    const tick = (): void => { void sync.ciclo().then(async (r) => { if (r.enviados > 0) opcoes.log?.(`sync: ${r.enviados} enviado(s), ${r.pendentes} pendente(s)`); const p = await sync.puxar(); if (p.recebidos > 0) opcoes.log?.(`sync: ${p.recebidos} recebido(s) da nuvem`) }).catch((e) => opcoes.log?.(`sync: ${String(e)}`)) }
    setTimeout(tick, 25_000).unref?.()
    setInterval(tick, 20_000).unref?.()
  }
  const caixa = criarCaixa(db, auth, agora)
  const estoque = criarEstoque(db, auth, agora)
  const ia = criarIA(db, auth, nuvem.acessoAtual, opcoes.nuvem ?? semNuvem, { salvarLancamento: gestao.salvar, salvarProduto: produtos.salvar as never, entradaLote: estoque.entradaLote })
  const funcionarios = criarFuncionarios(db, auth, agora)
  const semImpressora: Impressora = { listar: async () => [], imprimir: async () => { throw new ErroNegocio('Impressão não está disponível neste modo.') } }
  const fechamentos = criarFechamentos(db, auth, agora, opcoes.impressora ?? semImpressora)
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
    'funcionarios:listar': (token) => funcionarios.listar(texto(token, 'token')),
    'funcionarios:salvar': (token, dados) => funcionarios.salvar(texto(token, 'token'), dados),
    'funcionarios:permissoes': (token, id) => funcionarios.permissoesDe(texto(token, 'token'), texto(id, 'id')),
    'funcionarios:salvarPermissoes': (token, id, p) => funcionarios.salvarPermissoes(texto(token, 'token'), texto(id, 'id'), Array.isArray(p) ? p.map(String) : []),
    'funcionarios:ativar': (token, id, ativo) => funcionarios.ativar(texto(token, 'token'), texto(id, 'id'), ativo === true),
    'perfis:listar': (token) => funcionarios.listarPerfis(texto(token, 'token')),
    'perfis:salvar': (token, id, permissoes) => funcionarios.salvarPerfil(texto(token, 'token'), texto(id, 'perfilId'), Array.isArray(permissoes) ? permissoes.map(String) : []),
    'produtos:listar': (token, filtro) => produtos.listar(texto(token, 'token'), filtro ?? {}),
    'produtos:salvar': (token, dados) => produtos.salvar(texto(token, 'token'), dados),
    'produtos:importar': (token, csv, aplicar) => produtos.importar(texto(token, 'token'), texto(csv, 'csv'), aplicar === true),
    'financeiro:resumo': (token, tipo, ref) => gestao.resumo(texto(token, 'token'), tipo, texto(ref, 'referencia')),
    'financeiro:salvar': (token, dados) => gestao.salvar(texto(token, 'token'), dados),
    'financeiro:excluir': (token, id) => gestao.excluir(texto(token, 'token'), texto(id, 'id')),
    'vendas:historico': (token, tipo, ref) => gestao.historico(texto(token, 'token'), tipo, texto(ref, 'referencia')),
    'vendas:detalhe': (token, id) => gestao.detalhe(texto(token, 'token'), texto(id, 'id')),
    'auditoria:listar': (token, dias) => gestao.auditoria(texto(token, 'token'), Number(dias)),
    'promocoes:listar': (token) => promocoes.listar(texto(token, 'token')),
    'promocoes:salvar': (token, d) => promocoes.salvar(texto(token, 'token'), d),
    'promocoes:excluir': (token, id) => promocoes.excluir(texto(token, 'token'), texto(id, 'id')),
    'balcao:garantir': (token) => balcao.garantir(texto(token, 'token')),
    'balanca:ler': (token) => { auth.exigirPermissao(texto(token, 'token'), 'pdv.vender'); const d = Number(lerConfig(db, 'balanca_digitos')) === 5 ? 5 : 4; return { digitos: d as 4 | 5, modo: lerConfig(db, 'balanca_modo') === 'peso' ? 'peso' as const : 'preco' as const } },
    'balanca:salvar': (token, c) => { auth.exigirPermissao(texto(token, 'token'), 'produtos.editar'); gravarConfig(db, 'balanca_digitos', c?.digitos === 5 ? '5' : '4', agora); gravarConfig(db, 'balanca_modo', c?.modo === 'peso' ? 'peso' : 'preco', agora) },
    'sistema:zerar': (token, c, modo) => zerarSis.zerar(texto(token, 'token'), texto(c, 'confirmacao'), modo === 'vendas' ? 'vendas' : 'tudo'),
    'chat:listar': (token) => chat.listar(texto(token, 'token')),
    'chat:enviar': (token, t) => chat.enviar(texto(token, 'token'), texto(t, 'texto')),
    'ia:perguntar': (token, m) => ia.perguntar(texto(token, 'token'), m),
    'ia:executar': (token, id) => ia.executar(texto(token, 'token'), texto(id, 'id')),
    'contas:listar': (token) => contas.listar(texto(token, 'token')),
    'contas:salvar': (token, d) => contas.salvar(texto(token, 'token'), d),
    'contas:pagar': (token, id) => contas.pagar(texto(token, 'token'), texto(id, 'id')),
    'contas:excluir': (token, id) => contas.excluir(texto(token, 'token'), texto(id, 'id')),
    'clientes:listar': (token) => clientes.listar(texto(token, 'token')),
    'clientes:salvar': (token, d) => clientes.salvar(texto(token, 'token'), d),
    'clientes:movimentos': (token, id) => clientes.movimentos(texto(token, 'token'), texto(id, 'id')),
    'clientes:receber': (token, d) => clientes.receber(texto(token, 'token'), d),
    'painel:dados': (token, dias) => gestao.painel(texto(token, 'token'), Number(dias)),
    'relatorios:vendas': (token, tipo, ref) => gestao.vendas(texto(token, 'token'), tipo, texto(ref, 'referencia')),
    'lojas:listar': (token) => lojas.listar(texto(token, 'token')),
    'lojas:salvar': (token, dados) => lojas.salvar(texto(token, 'token'), dados),
    'metas:mes': (token) => lojas.metaMes(texto(token, 'token')),
    'nuvem:estado': (token) => ({ ...nuvem.estado(texto(token, 'token')), ...sync.contagens(), ultimoEnvioEm: sync.ultimoEnvio() }),
    'nuvem:enviar-agora': async (token) => { nuvem.estado(texto(token, 'token')); return sync.ciclo(1000) },
    'nuvem:problemas': (token) => { nuvem.estado(texto(token, 'token')); return sync.problemas() },
    'nuvem:tentar-de-novo': (token) => { nuvem.estado(texto(token, 'token')); sync.tentarDeNovo() },
    'nuvem:sql': (token, email) => nuvem.sqlRegistro(texto(token, 'token'), texto(email, 'email')),
    'nuvem:conectar': (token, email, senha) => nuvem.conectar(texto(token, 'token'), texto(email, 'email'), texto(senha, 'senha')),
    'nuvem:desconectar': (token) => nuvem.desconectar(texto(token, 'token')),
    'produtos:excluir': (token, id) => produtos.excluir(texto(token, 'token'), texto(id, 'id')),
    'produtos:por-codigo': (token, codigo) => produtos.porCodigo(texto(token, 'token'), texto(codigo, 'codigo')),
    'categorias:listar': (token) => produtos.listarCategorias(texto(token, 'token')),
    'categorias:salvar': (token, dados) => produtos.salvarCategoria(texto(token, 'token'), dados),
    'categorias:excluir': (token, id) => produtos.excluirCategoria(texto(token, 'token'), texto(id, 'id')),
    'caixa:atual': (token) => caixa.atual(texto(token, 'token')),
    'caixa:abrir': (token, valor) => caixa.abrir(texto(token, 'token'), valor),
    'caixa:resumo': (token) => caixa.resumo(texto(token, 'token')),
    'caixa:fechar': (token, contado) => {
      const r = caixa.fechar(texto(token, 'token'), contado)
      // Depois de fechar o caixa é o melhor momento para guardar uma cópia: o dia terminou.
      if (opcoes.pastaDados) {
        try { criarBackup(db, opcoes.pastaDados, agora, 'fechamento') } catch (e) { opcoes.log?.(`backup do fechamento falhou: ${(e as Error).message}`) }
      }
      return r
    },
    'caixa:fecharSemContagem': (token) => {
      const r = caixa.fecharSemContagem(texto(token, 'token'))
      // Depois de fechar o caixa é o melhor momento para guardar uma cópia: o dia terminou.
      if (opcoes.pastaDados) {
        try { criarBackup(db, opcoes.pastaDados, agora, 'fechamento') } catch (e) { opcoes.log?.(`backup do fechamento falhou: ${(e as Error).message}`) }
      }
      return r
    },
    'fechamentos:relatorio': (token, tipo, ref) => fechamentos.relatorio(texto(token, 'token'), tipo, texto(ref, 'referencia')),
    'impressao:impressoras': (token) => fechamentos.impressoras(texto(token, 'token')),
    'impressao:definir': (token, nome) => fechamentos.definir(texto(token, 'token'), nome === null ? null : texto(nome, 'nome')),
    'impressao:modo': (token, m) => fechamentos.definirModo(texto(token, 'token'), String(m)),
    'impressao:produtos': (token, sim) => fechamentos.definirProdutos(texto(token, 'token'), sim === true),
    'impressao:bobina': (token, mm) => fechamentos.definirBobina(texto(token, 'token'), Number(mm)),
    'impressao:fechamento': (token, tipo, ref) => fechamentos.imprimirFechamento(texto(token, 'token'), tipo, texto(ref, 'referencia')),
    'impressao:caixa': (token, n) => fechamentos.imprimirCaixa(texto(token, 'token'), Number(n)),
    'backup:listar': (token) => {
      auth.exigirPermissao(texto(token, 'token'), 'config.gerenciar')
      return { backups: listarBackups(pastaDados()), pasta: pastaBackups(pastaDados()), pastaExtra: lerConfig(db, 'backup_pasta_extra') || null, ultimoEm: lerConfig(db, 'backup_ultimo_em') || null }
    },
    'backup:agora': (token) => {
      auth.exigirPermissao(texto(token, 'token'), 'config.gerenciar')
      return criarBackup(db, pastaDados(), agora, 'manual')
    },
    'backup:pasta-extra': async (token, definir) => {
      const s = auth.exigirPermissao(texto(token, 'token'), 'config.gerenciar')
      if (!definir) { definirPastaExtra(db, agora, s.usuario.id, null); return null }
      const escolhida = (await opcoes.escolherPasta?.()) ?? null
      if (!escolhida) return lerConfig(db, 'backup_pasta_extra') || null
      try { definirPastaExtra(db, agora, s.usuario.id, escolhida) } catch { throw new ErroNegocio('Não consegui gravar nessa pasta. Escolha outra.') }
      return escolhida
    },
    'backup:restaurar': (token, nome) => {
      const s = auth.exigirPermissao(texto(token, 'token'), 'config.gerenciar')
      prepararRestauracao(db, pastaDados(), agora, s.usuario.id, texto(nome, 'nome'))
      // Dá um instante para a tela receber a resposta antes de fechar.
      setTimeout(() => opcoes.reiniciar?.(), 400)
    },
    'vendas:registrar': (token, venda) => caixa.registrarVenda(texto(token, 'token'), venda),
    'estoque:saldos': (token) => estoque.saldos(texto(token, 'token')),
    'estoque:movimentar': (token, d) => estoque.movimentar(texto(token, 'token'), d),
    'estoque:validades': (token) => estoque.validades(texto(token, 'token')),
    'estoque:ajustar': (token, d) => estoque.ajustar(texto(token, 'token'), d),
    'estoque:avisarFalta': (token, ids, obs) => estoque.avisarFalta(texto(token, 'token'), Array.isArray(ids) ? ids.map(String) : [], String(obs ?? '')),
    'estoque:entradaLote': (token, itens, m) => estoque.entradaLote(texto(token, 'token'), itens, String(m ?? '')),
    'estoque:contagemLote': (token, itens) => estoque.contagemLote(texto(token, 'token'), itens),
    'estoque:minimo': (token, id, min) => estoque.minimo(texto(token, 'token'), texto(id, 'id'), min),
    'estoque:historico': (token, id) => estoque.historico(texto(token, 'token'), texto(id, 'id')),
    'vendas:caixa': (token) => caixa.vendasDoCaixa(texto(token, 'token')),
    'vendas:cancelar': (token, d) => caixa.cancelarVenda(texto(token, 'token'), d),
    'caixa:movimento': (token, d) => caixa.movimento(texto(token, 'token'), d),
    'caixa:reabrir': (token, n, m, pin) => caixa.reabrir(texto(token, 'token'), Number(n), String(m ?? ''), typeof pin === 'string' ? pin : undefined),
    'caixa:fiado': (token) => { auth.exigirPermissao(texto(token, 'token'), 'pdv.vender'); return caixa.fiadoAtivo() },
    'caixa:definirFiado': (token, sim) => caixa.definirFiado(texto(token, 'token'), sim === true),
    'caixa:movimentos': (token) => caixa.movimentosAbertos(texto(token, 'token')),
    'caixa:desfazerMovimento': (token, id) => caixa.desfazerMovimento(texto(token, 'token'), texto(id, 'id')),
    'caixa:contagem': (token) => { auth.exigirPermissao(texto(token, 'token'), 'pdv.vender'); return caixa.contagemAtiva() },
    'caixa:definirContagem': (token, sim) => caixa.definirContagem(texto(token, 'token'), sim === true),
    'caixa:conferir': (token, v) => caixa.conferir(texto(token, 'token'), Number(v)),
    'impressao:movimento': (token, id) => fechamentos.imprimirMovimento(texto(token, 'token'), texto(id, 'id')),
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
      const falha = (erro: unknown): never => {
        if (erro instanceof ErroNegocio) throw erro
        console.error(`[ipc:${canal}]`, erro)
        throw new Error('Não foi possível concluir a operação. Tente novamente.')
      }
      try {
        const r = (handlers[canal] as (...a: unknown[]) => unknown)(...args)
        return r instanceof Promise ? r.catch(falha) : r
      } catch (erro) {
        return falha(erro)
      }
    })
  }
}
