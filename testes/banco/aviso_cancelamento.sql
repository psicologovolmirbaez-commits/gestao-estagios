-- Aviso de supervisão cancelada ou excluída: só aparece quando não foi o próprio estagiário quem cancelou.
\ir preparo.sql
create function t.avisar(i text) returns boolean language sql as $$ select (x->>'avisar')::boolean from jsonb_array_elements(minha_semana('2040-02-06')->'supervisoes') x where x->>'id' = i $$;
grant execute on function t.avisar(text) to authenticated;
select t.como('adm@x.com') \g /dev/null
set role authenticated;
select supervisao_salvar(i, t.su(jsonb_build_object('hora', h, 'estagiario', e)), null) from (values ('s1','08:00','e1'), ('s2','09:00','e1'), ('s3','10:00','e1'), ('s4','11:00','e2'), ('s5','12:00','e1')) v(i, h, e) \g /dev/null
select supervisao_salvar('s1', t.dado('supervisoes','s1') || '{"situacao":"Cancelada"}', t.versao('supervisoes','s1')) \g /dev/null
select supervisao_salvar('s4', t.dado('supervisoes','s4') || '{"situacao":"Cancelada"}', t.versao('supervisoes','s4')) \g /dev/null
select t.como('e1@x.com') \g /dev/null
select supervisao_cancelar('s2', t.versao('supervisoes', 's2')) \g /dev/null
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
create function pg_temp.x(i text) returns jsonb language sql as $$ select jsonb_agg(x) from jsonb_array_elements(minha_semana('2040-02-06')->'supervisoes') x where x->>'id' = i $$;
select t.ok('excluída que o psicólogo marcou chega só com data e hora, e a tela decide se avisa', pg_temp.x('s3') = '[{"id":"s3","data":"2040-02-10","hora":"10:00","situacao":"Excluída"}]');
select t.ok('excluir a cancelada tira o aviso de cancelamento', pg_temp.x('s1') is null);
select t.ok('excluída de outra semana também chega', jsonb_path_exists(minha_semana('2027-01-04'), '$.supervisoes[*] ? (@.id == "s3")'));
select t.como('adm@x.com') \g /dev/null
select exclusao_desfazer('supervisoes', 's3') \g /dev/null
select t.como('e1@x.com') \g /dev/null
select t.ok('desfazer a exclusão tira o aviso', pg_temp.x('s3') @> '[{"situacao":"Confirmada"}]' and jsonb_array_length(pg_temp.x('s3')) = 1);
select t.como('adm@x.com') \g /dev/null
select supervisao_salvar('dele', t.su('{"hora":"16:00","estagiario":"e2","obs":"segredo"}'), null), supervisao_salvar('rec', t.su('{"hora":"17:00","situacao":"Recusada"}'), null) \g /dev/null
select cadastro_excluir('supervisoes', i, t.versao('supervisoes', i)) from unnest('{dele,rec}'::text[]) i \g /dev/null
select t.como('e1@x.com') \g /dev/null
select t.ok('a excluída de outro estagiário não aparece', pg_temp.x('dele') is null);
select t.ok('recusada e depois excluída não aparece', pg_temp.x('rec') is null);

\echo --- Pedida pelo estagiário: recusar ou cancelar, nunca excluir
reset role;
create temp table livre as select data, hora from (select d.data::date, h.hora from jsonb_to_recordset(supervisao_horarios(((now() at time zone 'America/Sao_Paulo')::date + 1), true)->'dias') d(data text, horas jsonb), jsonb_array_elements_text(d.horas) h(hora)) x order by 1, 2 limit 1;
grant select on livre to authenticated; set role authenticated;
select supervisao_pedir((select data from livre), (select hora from livre), true, '') \g /dev/null
reset role; create temp table ped as select id from public.registros where colecao = 'supervisoes' and dados->>'situacao' = 'Pedida'; grant select on ped to authenticated; set role authenticated;
select t.ok('o pedido entrou', (select count(*) = 1 from ped));
select t.como('adm@x.com') \g /dev/null
select t.recusa('pedida não se exclui', $$select cadastro_excluir('supervisoes', (select id from ped), t.versao('supervisoes', (select id from ped)))$$, 'pedida pelo estagiário');
select supervisao_responder((select id from ped), 'Confirmada', '', t.versao('supervisoes', (select id from ped))) \g /dev/null
select t.recusa('nem depois de confirmada', $$select cadastro_excluir('supervisoes', (select id from ped), t.versao('supervisoes', (select id from ped)))$$, 'pedida pelo estagiário');
select supervisao_salvar(id, t.dado('supervisoes', id) || '{"situacao":"Cancelada"}', t.versao('supervisoes', id)) from ped \g /dev/null
select t.recusa('nem cancelada', $$select cadastro_excluir('supervisoes', (select id from ped), t.versao('supervisoes', (select id from ped)))$$, 'pedida pelo estagiário');
select t.como('e1@x.com') \g /dev/null
select t.ok('cancelar avisa', t.avisar((select id from ped)));
select t.como('adm@x.com') \g /dev/null
select t.fora(format('delete from public.registros where id = %L', id)) from ped \g /dev/null
select t.como('e1@x.com') \g /dev/null
select t.ok('apagada por fora, no roteiro de exclusão de dados, não vira aviso', pg_temp.x((select id from ped)) is null);
select t.como('adm@x.com') \g /dev/null
select t.ok('desfazer pelo Histórico continua valendo', exclusao_desfazer('supervisoes', (select id from ped)) is not null and t.dado('supervisoes', (select id from ped))->>'situacao' = 'Cancelada');
select supervisao_salvar(id, t.dado('supervisoes', id) || '{"situacao":"Confirmada"}', t.versao('supervisoes', id)) from ped \g /dev/null
select t.fora(format('delete from public.registros where id = %L', id)) from ped \g /dev/null
select copia_restaurar(jsonb_build_array(jsonb_build_object('colecao', 'supervisoes', 'id', id, 'dados', t.su(jsonb_build_object('data', (select data from livre), 'hora', (select hora from livre)))))) from ped \g /dev/null
select t.ok('restaurar a cópia traz a pedida de volta', t.dado('supervisoes', (select id from ped))->>'situacao' = 'Confirmada');
select estagiario_encerrar('e1', t.versao('estagiarios','e1'), 'Concluído', to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'), estagiario_saida('e1')->>'marca') \g /dev/null
select t.ok('encerrar o estágio cancela a pedida', t.dado('supervisoes', (select id from ped))->>'situacao' = 'Cancelada');
select estagiario_reabrir('e1', t.versao('estagiarios','e1'), estagiario_reabertura('e1')->>'marca', array['supervisoes/' || (select id from ped)]) \g /dev/null
select t.ok('reabrir o estágio devolve a pedida', t.dado('supervisoes', (select id from ped))->>'situacao' = 'Confirmada');
reset role;
select t.ok('a consulta volta a contar no limite de uso', (select provolatile = 'v' from pg_proc where oid = 'public.minha_semana(date)'::regprocedure));
