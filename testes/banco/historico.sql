-- Pesquisa e paginação do histórico (SQL 26, 27 e 29).
\ir preparo.sql
create function t.p(t text, campos text[] default '{}', colecoes text[] default '{}', acoes text[] default '{}') returns jsonb language sql as $$
  select jsonb_build_object('t', t, 'n', regexp_replace(t, '\D', '', 'g'), 'campos', campos, 'colecoes', colecoes, 'acoes', acoes) $$;
create function t.acha(variadic p jsonb[]) returns text language sql as $$
  select coalesce(string_agg(x->>'registro' || ':' || (x->>'acao'), ' ' order by (x->>'id')::bigint), '') from jsonb_array_elements(public.historico_buscar(to_jsonb(p), null, null, null, 1, 50)->'itens') x $$;
grant usage on schema t to anon; grant execute on all functions in schema t to authenticated, anon;
truncate public.historico restart identity;
delete from public.registros; truncate public.historico restart identity;
insert into historico (quando, quem, acao, colecao, registro, antes, depois) values
 ('2026-03-01 12:00-03','adm@x.com','incluiu','pessoas','e1',null,'{"nome":"Larissa Prado","telefone":"51900000001","cidade":"Canoas"}'),
 ('2026-03-02 12:00-03','larissa@x.com','alterou','pessoas','e1','{"nome":"Larissa Prado","telefone":"51900000001","cidade":"Canoas"}','{"nome":"Larissa Conceição","telefone":"51977770123","cidade":"Canoas"}'),
 ('2026-03-03 23:30-03','adm@x.com','alterou','estagiarios','e1','{"pessoa":"e1","obs":""}','{"pessoa":"e1","obs":"Prefere mensagem a telefone"}'),
 ('2026-03-04 12:00-03','adm@x.com','incluiu','atendimentos','a1',null,'{"paciente":"p1","estagiario":"e1","data":"2026-12-20","hora":"10:00","situacao":"Agendado"}'),
 ('2026-03-05 12:00-03','adm@x.com','alterou','atendimentos','a1','{"paciente":"p1","estagiario":"e1","data":"2026-12-20","hora":"10:00"}','{"paciente":"p1","estagiario":"e2","data":"2026-12-20","hora":"10:00"}'),
 ('2026-03-06 12:00-03','adm@x.com','excluiu','pacientes','p1','{"nome":"Zuleica","pessoa":"segredo1"}',null),
 ('2026-03-07 12:00-03','adm@x.com','incluiu','reunioes','r1',null,'{"tipo":"Mensal","data":"2026-04-01","presentes":["e1"],"pauta":"100% dos casos"}'),
 ('2026-03-08 12:00-03','adm@x.com','alterou','relatorios','k1','{"titulo":"Semana 1","estagiario":"e1","situacao":"Enviado"}','{"titulo":"Semana 1","estagiario":"e1","situacao":"Aprovado"}');
insert into t.cadastro values ('estagiarios','e1','{"nome":"Larissa Conceição"}'), ('estagiarios','e2','{"nome":"Bruno"}');
delete from historico where id > 8;

\echo --- Quem pode
select t.como('e1@x.com') \g /dev/null
set role authenticated;
select t.recusa('estagiário não pesquisa', $$select historico_buscar('[]', null, null, null, 1, 20)$$, 'Só o administrador');
reset role; set role anon;
select t.recusa('nem quem não entrou', $$select historico_buscar('[]', null, null, null, 1, 20)$$, 'permission denied');
reset role; select t.como('adm@x.com') \g /dev/null
set role authenticated;

\echo --- Pesquisa
select t.ok('nome traz tudo da pessoa, com o nome antigo', t.acha(t.p('PRADO')) = 'e1:incluiu e1:alterou e1:alterou a1:incluiu a1:alterou r1:incluiu k1:alterou');
select t.ok('sem acento', t.acha(t.p('conceicao')) = t.acha(t.p('prado')));
select t.ok('campo alterado e palavra no texto', t.acha(t.p('telefone', '{pessoas.telefone}')) = 'e1:alterou e1:alterou');
select t.ok('campo de outro cadastro não confunde', t.acha(t.p('xyz', '{faculdades.telefone}')) = '');
select t.ok('telefone por parte dos números', t.acha(t.p('97777-0123')) = 'e1:alterou');
select t.ok('todas as palavras precisam aparecer', t.acha(t.p('larissa'), t.p('hora', '{atendimentos.hora}'), t.p('excluiu', '{}', '{}', '{excluiu}')) = '');
select t.ok('ação e cadastro juntos', t.acha(t.p('excluiu', '{}', '{}', '{excluiu}'), t.p('paciente', '{atendimentos.paciente}', '{pacientes}')) = 'p1:excluiu');
select t.ok('valor de antes e de depois', t.acha(t.p('enviado')) = 'k1:alterou' and t.acha(t.p('aprovado')) = 'k1:alterou');
select t.ok('valor que não mudou não conta', t.acha(t.p('canoas')) = 'e1:incluiu');
select t.fora($f$insert into historico (quando, quem, acao, colecao, registro, antes, depois) values ('2026-03-09 12:00-03','adm@x.com','alterou','faculdades','f1','{"nome":"UFX"}','{"nome":"UFX","coordTel":"","coordObs":"Recado"}')$f$) \g /dev/null
select t.ok('campo gravado vazio não conta como alterado', t.acha(t.p('xyz', '{faculdades.coordTel}')) = '' and t.acha(t.p('recado')) = 'f1:alterou');
select t.fora($f$delete from historico where registro = 'f1'$f$) \g /dev/null
select t.ok('estagiário trocado aparece pelos dois nomes', t.acha(t.p('bruno')) = 'a1:alterou');
select t.ok('data do atendimento', t.acha(t.p('2026-12-20')) = 'a1:incluiu a1:alterou');
select t.ok('quem mudou', t.acha(t.p('larissa@x.com')) = 'e1:alterou');
select t.ok('paciente já excluído, pelo nome', t.acha(t.p('zuleica')) = 'a1:incluiu a1:alterou p1:excluiu');
select t.ok('e o nome dele volta com a linha', historico_buscar(jsonb_build_array(t.p('zuleica')), null, null, null, 1, 50)->'nomes' = '{"p1":"Zuleica"}');
select t.ok('código interno não é pesquisado', t.acha(t.p('segredo1')) = '');
select t.ok('% e _ valem como texto', t.acha(t.p('100%')) = 'r1:incluiu' and t.acha(t.p('1_0')) = '');
select t.recusa('palavras demais', $$select historico_buscar((select jsonb_agg(t.p('a')) from generate_series(1, 11)), null, null, null, 1, 20)$$, 'até 10 palavras');
select t.recusa('formato errado', $$select historico_buscar('{}', null, null, null, 1, 20)$$, 'até 10 palavras');

\echo --- Período e páginas
select t.ok('período no horário de Brasília', historico_buscar('[]', '2026-03-03', '2026-03-03', null, 1, 20)->>'total' = '1' and historico_buscar(jsonb_build_array(t.p('larissa')), '2026-03-03', '2026-03-03', null, 1, 20)->>'total' = '1');
select t.ok('mais recentes primeiro, com total', x->>'total' = '8' and x->'itens'->0->>'id' = '8' and jsonb_array_length(x->'itens') = 3) from historico_buscar('[]', null, null, null, 1, 3) x;
select t.ok('última página', x->'itens'->0->>'id' = '2' and jsonb_array_length(x->'itens') = 2) from historico_buscar('[]', null, null, null, 3, 3) x;
select t.fora($f$insert into historico (quem, acao, colecao, registro, depois) values ('adm@x.com','incluiu','estudos','l1','{"titulo":"Novo"}')$f$) \g /dev/null
select t.ok('registro novo não desloca as páginas', x->>'total' = '8' and x->'itens'->0->>'id' = '5') from historico_buscar('[]', null, null, 8, 2, 3) x;
select t.ok('nem na pesquisa', historico_buscar(jsonb_build_array(t.p('adm@x.com')), null, null, 8, 1, 3)->>'total' = '7' and historico_buscar(jsonb_build_array(t.p('novo')), null, null, 8, 1, 3)->>'total' = '0');
select t.ok('página e tamanho fora do limite são ajustados', jsonb_array_length(historico_buscar('[]', null, null, null, -5, 0)->'itens') = 1 and historico_buscar('[]', null, null, null, 99, 20)->'itens' = '[]');

\echo --- Estagiário excluído
select cadastro_excluir('estagiarios','e2', t.versao('estagiarios','e2')) \g /dev/null
select t.ok('o nome de quem foi excluído acha o estágio e os compromissos', t.acha(t.p('bruno')) = 'a1:alterou e2:excluiu e2:excluiu');
select t.ok('e volta com as linhas', historico_buscar(jsonb_build_array(t.p('bruno')), null, null, null, 1, 50)->'nomes'->>'e2' = 'Bruno');
