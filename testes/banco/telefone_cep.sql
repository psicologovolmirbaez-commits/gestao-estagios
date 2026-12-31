-- Telefone, CEP e ramal: texto, só com os números.
\ir preparo.sql

\echo --- O que vale
select t.ok(tipo || ': ' || v, privado.numero_valido(tipo, v) = r) from (values
  ('telefone','51999998888',true), ('telefone','5134701234',true), ('telefone','4792746334',true), ('telefone','5532221234',true),
  ('telefone','(51) 99999-8888',false), ('telefone','5551999998888',false), ('telefone','999998888',false), ('telefone','20999998888',false), ('telefone','51899998888',false), ('telefone','5110001234',false), ('telefone','08001234567',false), ('telefone','abc',false),
  ('telefone0800','08001234567',true), ('telefone0800','5134701234',true),
  ('cep','01310100',true), ('cep','92010-000',false), ('cep','9201000',false), ('ramal','0123',true), ('ramal','1234567',false)) x(tipo, v, r);

\echo --- Gravação pelo administrador
select t.como('adm@x.com') \g /dev/null
set role authenticated;
create function pg_temp.es(o jsonb) returns jsonb language sql as $$ select '{"nome":"Nova","email":"nova@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f0"}'::jsonb || o $$;
select estagiario_salvar('n1', pg_temp.es('{"telefone":"5134701234","urgTel":"51988880002","cep":"01310100"}'), null) \g /dev/null
select t.ok('fica como texto, só com números', t.dado('estagiarios','n1') @> '{"telefone":"5134701234","urgTel":"51988880002","cep":"01310100"}');
select t.recusa('estagiário: ' || c, format('select estagiario_salvar(%L, pg_temp.es(%L), null)', 'n2', jsonb_build_object(c, 'abc')), a) from (values ('telefone','Telefone'), ('urgTel','Telefone do contato'), ('cep','CEP')) x(c, a);
select faculdade_salvar('f0', t.dado('faculdades','f0') || '{"coordTel":"08001234567","coordRamal":"012"}', t.versao('faculdades','f0')) \g /dev/null
select t.ok('faculdade com 0800 e ramal', t.dado('faculdades','f0') @> '{"coordTel":"08001234567","coordRamal":"012"}');
select t.recusa('ramal só com números', $$select faculdade_salvar('f0', t.dado('faculdades','f0') || '{"coordRamal":"sala 2"}', t.versao('faculdades','f0'))$$, 'Ramal');

select t.recusa('restaurar uma cópia segue a mesma regra', $$select copia_restaurar(('[{"colecao":"faculdades","id":"f0","dados":'||(t.modelo('faculdades')||'{"nome":"F0","coordTel":"abc"}')::text||'}]')::jsonb)$$, 'Telefone');

\echo --- O próprio aluno
reset role; insert into aceites (email, estagiario, versao, confirmou_envio, aceitou_politica) values ('nova@x.com','n1',1,true,true);
select t.como('nova@x.com') \g /dev/null
set role authenticated;
create function pg_temp.fi(o jsonb) returns jsonb language sql as $$ select '{"telefone":"5134701234","cep":"","cidade":"Canoas","endereco":"Rua A","numero":"1","complemento":"Casa","bairro":"Centro","urgNome":"Mãe","urgPar":"Mãe","urgTel":"5134705678"}'::jsonb || o $$;
select meus_dados_salvar(pg_temp.fi('{"cep":"92010000"}'), (meus_dados()->>'versao')::timestamptz) \g /dev/null
select t.ok('fixo serve para o aluno e para o contato', t.dado('estagiarios','n1') @> '{"telefone":"5134701234","urgTel":"5134705678","cep":"92010000"}');
select t.recusa('telefone sem DDD', $$select meus_dados_salvar(pg_temp.fi('{"telefone":"988880001"}'), (meus_dados()->>'versao')::timestamptz)$$, 'seu telefone');
select t.recusa('contato sem DDD', $$select meus_dados_salvar(pg_temp.fi('{"urgTel":"34701234"}'), (meus_dados()->>'versao')::timestamptz)$$, 'telefone do contato');
select t.recusa('CEP errado', $$select meus_dados_salvar(pg_temp.fi('{"cep":"9201"}'), (meus_dados()->>'versao')::timestamptz)$$, 'CEP');
