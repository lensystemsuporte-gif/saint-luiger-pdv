import { describe, expect, it } from 'vitest'
import { criarAuth } from '../src/main/servicos/auth'
import { criarChat } from '../src/main/servicos/chat'
import { bancoConfigurado } from './ajuda'

describe('chat entre lojas', () => {
  it('envia, lista em ordem, marca as minhas e recusa vazio/longo', () => {
    const { db, relogio } = bancoConfigurado()
    const auth = criarAuth(db, relogio.agora)
    const a = db.prepare('SELECT id FROM usuarios WHERE codigo = 1').get() as { id: string }
    const l = auth.entrar(a.id, '482915'); if (!l.ok) throw new Error('login')
    const t = l.sessao.token
    const chat = criarChat(db, auth, relogio.agora)
    expect(() => chat.enviar(t, '   ')).toThrow()
    expect(() => chat.enviar(t, 'x'.repeat(501))).toThrow()
    chat.enviar(t, 'Acabou o picolé de uva')
    // mensagem vinda de outra loja (como chega pela nuvem)
    db.prepare("INSERT INTO chat_mensagens (id, loja_id, loja_nome, usuario_id, autor_nome, texto, criado_em) VALUES ('m2','outra','Loja 02','u','Maria','Mando amanhã',?)").run(new Date(relogio.agora().getTime() + 1000).toISOString())
    const m = chat.listar(t)
    expect(m.map((x) => x.texto)).toEqual(['Acabou o picolé de uva', 'Mando amanhã'])
    expect(m.map((x) => x.minha)).toEqual([true, false])
  })
})
