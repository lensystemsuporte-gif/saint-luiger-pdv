import pg from 'pg'
import fs from 'node:fs'
const d='./supabase/migrations/'
await new pg.Client({host:'localhost',port:54329,user:'postgres',database:'postgres'}).connect().then(async x=>{await x.query('DROP DATABASE IF EXISTS rls_t2');await x.query('CREATE DATABASE rls_t2');await x.end()})
const c=new pg.Client({host:'localhost',port:54329,user:'postgres',database:'rls_t2'});await c.connect()
await c.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$; DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
 CREATE SCHEMA auth; CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb $$;
 GRANT USAGE ON SCHEMA auth, public TO anon, authenticated; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
 CREATE SCHEMA app; GRANT USAGE ON SCHEMA app TO anon, authenticated;`)
await c.query(fs.readFileSync(d+'20261214000001_base.sql','utf8').replace('CREATE SCHEMA IF NOT EXISTS app;',''))
await c.query(fs.readFileSync(d+'20261215000002_catalogo_e_vendas.sql','utf8'))
await c.query(fs.readFileSync(d+'20261215000003_versao_monotona.sql','utf8'))
await c.query('GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated; GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO authenticated, anon')
let ok=0,falhas=[];const T=(n,x)=>{x?ok++:falhas.push(n)}
const L1='11111111-1111-4111-8111-111111111111',L2='22222222-2222-4222-8222-222222222222',ts="'2026-12-14T10:00:00Z'"
const U1='a0000000-0000-4000-8000-000000000002',U2='a0000000-0000-4000-8000-000000000003'
const T1='c0000000-0000-4000-8000-000000000001',T2='c0000000-0000-4000-8000-000000000002'
await c.query(`INSERT INTO perfis VALUES ('caixa','Operador',true,${ts},${ts},1);
INSERT INTO lojas (id,codigo,nome,criado_em,atualizado_em) VALUES ('${L1}','01','L1',${ts},${ts}),('${L2}','02','L2',${ts},${ts});
INSERT INTO terminais (id,loja_id,numero,criado_em,atualizado_em) VALUES ('${T1}','${L1}',1,${ts},${ts}),('${T2}','${L2}',1,${ts},${ts});
INSERT INTO usuarios (id,codigo,nome,perfil_id,loja_id,pin_hash,criado_em,atualizado_em) VALUES ('${U1}',2,'Y','caixa','${L1}','h',${ts},${ts}),('${U2}',3,'A','caixa','${L2}','h',${ts},${ts});
INSERT INTO produtos (id,nome,preco_centavos,criado_em,atualizado_em) VALUES ('d0000000-0000-4000-8000-000000000001','Pic',199,${ts},${ts});
INSERT INTO caixa_sessoes (id,numero,loja_id,terminal_id,operador_id,aberta_em,valor_inicial_centavos,criado_em,atualizado_em) VALUES ('e0000000-0000-4000-8000-000000000002',10000001,'${L2}','${T2}','${U2}',${ts},0,${ts},${ts});
INSERT INTO vendas (id,numero,caixa_sessao_id,loja_id,terminal_id,operador_id,criada_em,subtotal_centavos,total_centavos,criado_em,atualizado_em) VALUES ('f0000000-0000-4000-8000-000000000002',1,'e0000000-0000-4000-8000-000000000002','${L2}','${T2}','${U2}',${ts},199,199,${ts},${ts});`)
async function como(cl,fn){await c.query('BEGIN');await c.query('SET LOCAL ROLE authenticated');await c.query('SELECT set_config($1,$2,true)',['request.jwt.claims',JSON.stringify(cl)]);try{return await fn()}finally{await c.query('ROLLBACK')}}
const falha=async(sql)=>{let b=false;try{await c.query('SAVEPOINT s;'+sql)}catch(e){b=true;await c.query('ROLLBACK TO s')}return b}
const t1={app_metadata:{papel:'terminal',loja_id:L1}},adm={app_metadata:{papel:'admin'}}
const P='d0000000-0000-4000-8000-000000000001'
await como(t1,async()=>{
 T('terminal lê catálogo',(await c.query('SELECT 1 FROM produtos')).rowCount===1)
 T('terminal grava produto',(await c.query(`INSERT INTO produtos (id,nome,preco_centavos,criado_em,atualizado_em) VALUES ('d0000000-0000-4000-8000-000000000009','Novo',100,${ts},${ts})`)).rowCount===1)
 T('terminal não vê vendas da Loja 02',(await c.query('SELECT 1 FROM vendas')).rowCount===0)
 T('terminal não vê caixa da Loja 02',(await c.query('SELECT 1 FROM caixa_sessoes')).rowCount===0)
 const cx=`e0000000-0000-4000-8000-000000000001`,vd=`f0000000-0000-4000-8000-000000000001`
 await c.query(`INSERT INTO caixa_sessoes (id,numero,loja_id,terminal_id,operador_id,aberta_em,valor_inicial_centavos,criado_em,atualizado_em) VALUES ('${cx}',10000001,'${L1}','${T1}','${U1}',${ts},0,${ts},${ts})`)
 T('terminal abre caixa na própria loja',true)
 T('terminal não abre caixa na Loja 02',await falha(`INSERT INTO caixa_sessoes (id,numero,loja_id,terminal_id,operador_id,aberta_em,valor_inicial_centavos,criado_em,atualizado_em) VALUES ('e0000000-0000-4000-8000-000000000007',5,'${L2}','${T2}','${U2}',${ts},0,${ts},${ts})`))
 await c.query(`INSERT INTO vendas (id,numero,caixa_sessao_id,loja_id,terminal_id,operador_id,criada_em,subtotal_centavos,total_centavos,criado_em,atualizado_em) VALUES ('${vd}',1,'${cx}','${L1}','${T1}','${U1}',${ts},199,199,${ts},${ts})`)
 await c.query(`INSERT INTO venda_itens (id,venda_id,produto_id,nome,unidade,qtd_milli,preco_unit_centavos,total_centavos) VALUES ('10000000-0000-4000-8000-000000000001','${vd}','${P}','Pic','UN',1000,199,199)`)
 await c.query(`INSERT INTO venda_pagamentos (id,venda_id,forma,valor_centavos,recebido_centavos) VALUES ('20000000-0000-4000-8000-000000000001','${vd}','pix',199,199)`)
 T('terminal grava venda, item e pagamento da própria loja',true)
 T('item em venda de outra loja é barrado',await falha(`INSERT INTO venda_itens (id,venda_id,produto_id,nome,unidade,qtd_milli,preco_unit_centavos,total_centavos) VALUES ('10000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000002','${P}','Pic','UN',1000,199,199)`))
 T('não altera valor da venda',await falha(`UPDATE vendas SET total_centavos=1, status='cancelada', versao=2 WHERE id='${vd}'`))
 T('não muda venda sem cancelar',await falha(`UPDATE vendas SET motivo_cancelamento='x', versao=2 WHERE id='${vd}'`))
 T('cancela venda com versão certa',(await c.query(`UPDATE vendas SET status='cancelada', cancelada_em=${ts}, cancelada_por='${U1}', motivo_cancelamento='erro', versao=2 WHERE id='${vd}'`)).rowCount===1)
 T('venda cancelada não muda mais',await falha(`UPDATE vendas SET status='cancelada', versao=3 WHERE id='${vd}'`))
 T('venda não se apaga',(await c.query(`DELETE FROM vendas`)).rowCount===0)
 T('movimento de estoque só da própria loja',await falha(`INSERT INTO estoque_movimentos (id,loja_id,produto_id,tipo,qtd_milli,criado_em) VALUES ('30000000-0000-4000-8000-000000000001','${L2}','${P}','entrada',1000,${ts})`))
 await c.query(`INSERT INTO estoque_movimentos (id,loja_id,produto_id,tipo,qtd_milli,criado_em) VALUES ('30000000-0000-4000-8000-000000000002','${L1}','${P}','entrada',1000,${ts})`)
 T('estoque não se altera',(await c.query(`UPDATE estoque_movimentos SET qtd_milli=5`)).rowCount===0)
 T('lançamento de outra loja é barrado',await falha(`INSERT INTO lancamentos (id,loja_id,tipo,categoria,valor_centavos,data,usuario_id,criado_em,atualizado_em) VALUES ('40000000-0000-4000-8000-000000000001','${L2}','despesa','Aluguel',100,'2026-12-01','${U2}',${ts},${ts})`))
})
await como(t1,async()=>{
 const PP='d0000000-0000-4000-8000-000000000001'
 T('versão pode pular (1 → 4)',(await c.query(`UPDATE produtos SET preco_centavos=250, versao=4 WHERE id='${PP}'`)).rowCount===1)
 T('versão igual é recusada',await falha(`UPDATE produtos SET preco_centavos=260, versao=4 WHERE id='${PP}'`))
 T('versão menor é recusada',await falha(`UPDATE produtos SET preco_centavos=260, versao=2 WHERE id='${PP}'`))
 T('PATCH com filtro versao<N não faz nada se a nuvem já está igual ou à frente',(await c.query(`UPDATE produtos SET preco_centavos=1 WHERE id='${PP}' AND versao < 4`)).rowCount===0)
 const ins=await c.query(`INSERT INTO produtos (id,nome,preco_centavos,criado_em,atualizado_em) VALUES ('${PP}','Pic',199,${ts},${ts}) ON CONFLICT (id) DO NOTHING`)
 T('reenviar o mesmo insert não duplica nem dá erro',ins.rowCount===0)
})
await como(adm,async()=>{
 T('admin vê vendas das duas lojas',(await c.query('SELECT 1 FROM vendas')).rowCount===1)
 T('admin não grava venda',await falha(`INSERT INTO vendas (id,numero,caixa_sessao_id,loja_id,terminal_id,operador_id,criada_em,subtotal_centavos,total_centavos,criado_em,atualizado_em) VALUES ('f0000000-0000-4000-8000-000000000009',9,'e0000000-0000-4000-8000-000000000002','${L2}','${T2}','${U2}',${ts},1,1,${ts},${ts})`))
})
await c.query('BEGIN');await c.query('SET LOCAL ROLE anon');let neg=false;try{await c.query('SELECT * FROM vendas')}catch(e){neg=/permission denied/.test(e.message)};await c.query('ROLLBACK');T('anon sem acesso às vendas',neg)
console.log(JSON.stringify({ok,falhas},null,1));await c.end();process.exit(falhas.length?1:0)
