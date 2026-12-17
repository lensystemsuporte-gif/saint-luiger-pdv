import pg from 'pg'
import fs from 'node:fs'
await new pg.Client({host:'localhost',port:54329,user:'postgres',database:'postgres'}).connect().then(async x=>{await x.query('DROP DATABASE IF EXISTS rls_t');await x.query('CREATE DATABASE rls_t');await x.end()})
const c = new pg.Client({ host: 'localhost', port: 54329, user: 'postgres', database: 'rls_t' })
await c.connect()
// Simula o que o Supabase já traz: papéis e auth.jwt()
await c.query(`
 DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$; DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
 CREATE SCHEMA auth;
 CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb $$;
 GRANT USAGE ON SCHEMA auth, public TO anon, authenticated;
 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
 CREATE SCHEMA app; GRANT USAGE ON SCHEMA app TO anon, authenticated;`)
const sql = fs.readFileSync(process.argv[2], 'utf8').replace('CREATE SCHEMA IF NOT EXISTS app;', '')
await c.query(sql)
await c.query('GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated; GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO authenticated, anon')
let ok = 0, falhas = []
const T = (nome, cond, extra='') => { if (cond) ok++; else falhas.push(nome + ' ' + extra) }
const L1='11111111-1111-4111-8111-111111111111', L2='22222222-2222-4222-8222-222222222222'
const P=(n)=>`'${n}'`
const ts="'2026-12-14T10:00:00Z'"
// carga como superusuário
await c.query(`INSERT INTO perfis VALUES ('admin','Administrador',true,${ts},${ts},1),('caixa','Operador',true,${ts},${ts},1);
 INSERT INTO lojas (id,codigo,nome,criado_em,atualizado_em) VALUES ('${L1}','01','Loja 01',${ts},${ts}),('${L2}','02','Loja 02',${ts},${ts});
 INSERT INTO usuarios (id,codigo,nome,perfil_id,loja_id,pin_hash,criado_em,atualizado_em) VALUES
  ('a0000000-0000-4000-8000-000000000001',1,'Admin','admin',NULL,'h',${ts},${ts}),
  ('a0000000-0000-4000-8000-000000000002',2,'Yasmin','caixa','${L1}','h',${ts},${ts}),
  ('a0000000-0000-4000-8000-000000000003',3,'Ana','caixa','${L2}','h',${ts},${ts});`)
async function como(claims, fn) {
  await c.query('BEGIN'); await c.query('SET LOCAL ROLE authenticated')
  await c.query('SELECT set_config($1,$2,true)', ['request.jwt.claims', JSON.stringify(claims)])
  try { return await fn() } finally { await c.query('ROLLBACK') }
}
const t1 = { app_metadata: { papel: 'terminal', loja_id: L1 } }
const adm = { app_metadata: { papel: 'admin' } }
// 1 terminal da loja 1 vê só a sua equipe + administração
await como(t1, async () => {
  const r = await c.query('SELECT nome FROM usuarios ORDER BY codigo')
  T('terminal L1 vê Admin+Yasmin e não Ana', r.rows.map(x=>x.nome).join()==='Admin,Yasmin', r.rows.map(x=>x.nome).join())
  const l = await c.query('SELECT codigo FROM lojas'); T('terminal L1 vê só a Loja 01', l.rows.length===1 && l.rows[0].codigo==='01')
  // não pode criar usuário na loja 2
  let bloqueou=false; try { await c.query(`SAVEPOINT s; INSERT INTO usuarios (id,codigo,nome,perfil_id,loja_id,pin_hash,criado_em,atualizado_em) VALUES ('a0000000-0000-4000-8000-000000000009',9,'X','caixa','${L2}','h',${ts},${ts})`)} catch(e){bloqueou=true; await c.query('ROLLBACK TO s')}
  T('terminal L1 não cria usuário na Loja 02', bloqueou)
  // não pode criar administração (loja nula)
  bloqueou=false; try { await c.query(`SAVEPOINT s; INSERT INTO usuarios (id,codigo,nome,perfil_id,loja_id,pin_hash,criado_em,atualizado_em) VALUES ('a0000000-0000-4000-8000-000000000008',8,'Y','admin',NULL,'h',${ts},${ts})`)} catch(e){bloqueou=true; await c.query('ROLLBACK TO s')}
  T('terminal não cria administração', bloqueou)
  // não altera a administração
  const u = await c.query(`UPDATE usuarios SET nome='Hack', versao=2 WHERE codigo=1`); T('terminal não altera Admin', u.rowCount===0)
  // altera a própria equipe com versão certa
  const u2 = await c.query(`UPDATE usuarios SET falhas=1, versao=2 WHERE codigo=2`); T('terminal altera Yasmin (versão 2)', u2.rowCount===1)
  // conflito de versão
  let conf=false; try { await c.query(`SAVEPOINT s; UPDATE usuarios SET falhas=2, versao=1 WHERE codigo=2`)} catch(e){conf=/conflito_versao/.test(e.message); await c.query('ROLLBACK TO s')}
  T('versão repetida gera conflito', conf)
  // auditoria: insere da própria loja, não de outra
  await c.query(`INSERT INTO auditoria (id,data,loja_id,acao) VALUES ('b0000000-0000-4000-8000-000000000001',${ts},'${L1}','LOGIN_OK')`); T('auditoria própria loja ok', true)
  bloqueou=false; try { await c.query(`SAVEPOINT s; INSERT INTO auditoria (id,data,loja_id,acao) VALUES ('b0000000-0000-4000-8000-000000000002',${ts},'${L2}','X')`)} catch(e){bloqueou=true; await c.query('ROLLBACK TO s')}
  T('auditoria de outra loja é barrada', bloqueou)
  // auditoria não se apaga nem altera
  const d = await c.query('DELETE FROM auditoria'); T('auditoria não apaga', d.rowCount===0)
  const up = await c.query("UPDATE auditoria SET acao='Z'"); T('auditoria não altera', up.rowCount===0)
  // config remota: lê, não grava
  const cr = await c.query('SELECT 1 FROM config_remota'); T('terminal lê config remota', cr.rowCount>=1)
  const cw = await c.query("UPDATE config_remota SET valor='9.9.9'"); T('terminal não grava config remota', cw.rowCount===0)
  // não grava lojas
  const lw = await c.query("UPDATE lojas SET nome='Z'"); T('terminal não altera lojas', lw.rowCount===0)
})
// admin: vê tudo e grava config remota
await como(adm, async () => {
  const r = await c.query('SELECT count(*)::int n FROM usuarios'); T('admin vê todos os usuários', r.rows[0].n===3)
  const w = await c.query("UPDATE config_remota SET valor='0.3.0' WHERE chave='versao_minima_app'"); T('admin grava config remota', w.rowCount===1)
})
// sem login / sem papel: nada
await como({}, async () => { const r = await c.query('SELECT count(*)::int n FROM usuarios'); T('token sem papel não vê nada', r.rows[0].n===0) })
await c.query('BEGIN'); await c.query('SET LOCAL ROLE anon')
let negado=false; try { await c.query('SELECT * FROM usuarios') } catch(e){ negado=/permission denied/.test(e.message) }
await c.query('ROLLBACK'); T('anon sem acesso (permission denied)', negado)
console.log(JSON.stringify({ ok, falhas }, null, 1))
await c.end()
process.exit(falhas.length ? 1 : 0)
