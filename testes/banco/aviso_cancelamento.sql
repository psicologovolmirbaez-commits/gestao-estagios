-- Aviso de supervisão cancelada (SQL 32): só aparece quando não foi o próprio estagiário quem cancelou.
\ir preparo.sql
create function t.avisar(i text) returns boolean language sql as $$ select (x->>'avisar')::boolean from jsonb_array_elements(minha_semana('2040-02-06')->'supervisoes') x where x->>'id' = i $$;
grant execute on function t.avisar(text) to authenticated;
select t.como('adm@x.com') \g /dev/null
set role authenticated;
select supervisao_salvar(i, t.su(jsonb_build_object('hora', h, 'estagiario', e)), null) from (values ('s1','08:00','e1'), ('s2','09:00','e1'), ('s3','10:00','e1'), ('s4','11:00','e2'), ('s5','12:00','e1')) v(i, h, e) \g /dev/null
select supervisao_salvar('s1', t.dado('supervisoes','s1') || '{"situacao":"Cancelada"}', t.versao('supervisoes','s1')) \g /dev/null
select supervisao_salvar('s4', t.dado('supervisoes','s4') || '{"situacao":"Cancelada"}', t.versao('supervisoes','s4')) \g /dev/null
select t.como('e1@x.com') \g /dev/null
select supervisao_cancelar('s2') \g /dev/null
select t.ok('cancelada pelo psicólogo avisa', t.avisar('s1'));
select t.ok('cancelada pelo próprio estagiário não avisa', t.avisar('s2') = false);
select t.ok('confirmada não leva a marca', t.avisar('s3') = false);
select t.ok('a de outro estagiário não aparece', t.avisar('s4') is null);
select t.como('adm@x.com') \g /dev/null
select supervisao_salvar('s2', t.dado('supervisoes','s2') || '{"resposta":"ok"}', t.versao('supervisoes','s2')) \g /dev/null
select t.como('e1@x.com') \g /dev/null
select t.ok('mexer depois no recado não muda quem cancelou', t.avisar('s2') = false);
select t.como('adm@x.com') \g /dev/null
select supervisao_salvar('s2', t.dado('supervisoes','s2') || '{"situacao":"Confirmada"}', t.versao('supervisoes','s2')) \g /dev/null
select supervisao_salvar('s2', t.dado('supervisoes','s2') || '{"situacao":"Cancelada"}', t.versao('supervisoes','s2')) \g /dev/null
select t.como('e1@x.com') \g /dev/null
select t.ok('reativada e cancelada de novo pelo psicólogo avisa', t.avisar('s2'));

\echo --- Excluída
select t.ok('ainda confirmada antes de excluir', (select x->>'situacao' = 'Confirmada' from jsonb_array_elements(minha_semana('2040-02-06')->'supervisoes') x where x->>'id' = 's3'));
select t.como('adm@x.com') \g /dev/null
select cadastro_excluir('supervisoes', i, t.versao('supervisoes', i)) from unnest('{s1,s3}'::text[]) i \g /dev/null
select t.como('e1@x.com') \g /dev/null
select t.ok('excluir a confirmada tira o aviso de marcação e não cria outro', t.avisar('s3') is null);
select t.ok('excluir a cancelada tira o aviso de cancelamento', t.avisar('s1') is null);
reset role;
select t.ok('a consulta volta a contar no limite de uso', (select provolatile = 'v' from pg_proc where oid = 'public.minha_semana(date)'::regprocedure));
