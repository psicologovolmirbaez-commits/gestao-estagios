-- Atendimentos que se repetem: marcar, mudar e excluir a série, e a saída do paciente. Cada linha "ok" é uma regra conferida.
\ir preparo.sql
select t.como('adm@x.com') \g /dev/null
set role authenticated;
create function pg_temp.dias(n integer, de date default '2040-01-10') returns date[] language sql as $$ select array(select de + 7 * g from generate_series(0, n - 1) g) $$;
create function pg_temp.lista() returns table (id text, d jsonb) language sql as $$ select id, dados from public.registros where colecao = 'atendimentos' and dados->>'serie' <> '' order by dados->>'data' $$;
create function pg_temp.id(n integer) returns text language sql as $$ select id from pg_temp.lista() offset n - 1 limit 1 $$;
create function pg_temp.v(n integer) returns timestamptz language sql as $$ select t.versao('atendimentos', pg_temp.id(n)) $$;

\echo --- Marcar
reset role; select t.como('e1@x.com') \g /dev/null
set role authenticated;
select t.recusa('estagiário não repete', $$select atendimento_repetir(t.at(), pg_temp.dias(3))$$, 'Só o administrador');
select t.recusa('nem muda a série', $$select atendimento_serie_salvar('a', t.at(), now())$$, 'Só o administrador');
select t.recusa('nem exclui', $$select atendimento_serie_excluir('a', now())$$, 'Só o administrador');
reset role; select t.como('adm@x.com') \g /dev/null
set role authenticated;
select t.recusa('uma data só', $$select atendimento_repetir(t.at(), pg_temp.dias(1))$$, 'duas datas');
select t.recusa('sem datas', $$select atendimento_repetir(t.at(), null)$$, 'duas datas');
select t.recusa('data repetida', $$select atendimento_repetir(t.at(), '{2040-01-10,2040-01-10,2040-01-17}')$$, 'duas datas');
select t.recusa('data vazia', $$select atendimento_repetir(t.at(), '{2040-01-10,null,2040-01-17}')$$, 'duas datas');
select t.recusa('vários dias por semana, mais de 2 meses', $$select atendimento_repetir(t.at(), '{2040-01-10,2040-01-12,2040-03-14}')$$, 'até 2 meses');
select t.recusa('mais de 6 meses', $$select atendimento_repetir(t.at(), '{2040-01-10,2040-07-17}')$$, 'até 6 meses');
select t.recusa('dados nulos', $$select atendimento_repetir(null, pg_temp.dias(3))$$, 'Confira os dados');
select t.recusa('as mesmas regras de um atendimento só', $$select atendimento_repetir(t.at('{"estagiario":"e4"}'), pg_temp.dias(3))$$, 'não é desta clínica');
select atendimento_salvar('b1', t.at('{"paciente":"p2","data":"2040-01-24"}'), null) \g /dev/null
select t.recusa('conflito em uma data recusa tudo', $$select atendimento_repetir(t.at(), pg_temp.dias(4))$$, 'Conflito de horário.*24/01/2040');
select t.ok('e nada ficou gravado', (select count(*) = 0 from pg_temp.lista()));
select t.ok('sem a data do conflito, marca as outras', atendimento_repetir(t.at('{"serie":"x","situacao":"Faltou"}'), '{2040-01-10,2040-01-17,2040-01-31,2040-02-07,2040-02-14}') = 5);
select t.ok('todas na mesma série e agendadas', (select count(*) = 5 and count(distinct d->>'serie') = 1 and bool_and(d->>'situacao' = 'Agendado' and d->>'serie' ~ '^r') from pg_temp.lista()));

\echo --- Mudar só um
select t.ok('a tela não troca a série', atendimento_salvar(pg_temp.id(3), t.at('{"data":"2040-01-31","obs":"só este","serie":"outra"}'), pg_temp.v(3))->'dados'->>'serie' = (select d->>'serie' from pg_temp.lista() limit 1));
select t.ok('os outros não mudam', (select count(*) = 1 from pg_temp.lista() where d->>'obs' = 'só este'));

\echo --- Mudar este e os seguintes
select t.recusa('com a tela desatualizada, não', $$select atendimento_serie_salvar(pg_temp.id(2), t.at('{"data":"2040-01-17"}'), '2020-01-01')$$, 'mudou depois');
select t.recusa('atendimento que não existe', $$select atendimento_serie_salvar('nada', t.at(), null)$$, 'não existe mais');
select t.ok('muda o horário deste e dos seguintes', atendimento_serie_salvar(pg_temp.id(2), t.at('{"data":"2040-01-17","hora":"11:00"}'), pg_temp.v(2)) = 4);
select t.ok('o anterior fica', (select string_agg(d->>'hora', ',') = '10:00,11:00,11:00,11:00,11:00' from pg_temp.lista()));
select t.ok('o que era diferente em um deles continua', (select d->>'obs' = 'só este' from pg_temp.lista() where d->>'data' = '2040-01-31'));
select t.ok('mudar uma semana não esbarra na própria série', atendimento_serie_salvar(pg_temp.id(3), t.at('{"data":"2040-02-07","hora":"11:00","obs":"só este"}'), pg_temp.v(3)) = 3);
select t.ok('os seguintes andam os mesmos dias', (select string_agg(d->>'data', ',') = '2040-01-10,2040-01-17,2040-02-07,2040-02-14,2040-02-21' from pg_temp.lista()));
select atendimento_salvar('b2', t.at('{"paciente":"p2","data":"2040-02-14","hora":"15:00"}'), null) \g /dev/null
select t.recusa('conflito em um deles recusa tudo', $$select atendimento_serie_salvar(pg_temp.id(2), t.at('{"data":"2040-01-17","hora":"15:00"}'), pg_temp.v(2))$$, 'Nada foi alterado. Conflito de horário.*14/02/2040');
select t.ok('e nenhum mudou', (select count(*) = 0 from pg_temp.lista() where d->>'hora' = '15:00'));
select atendimento_situacao(pg_temp.id(4), 'Cancelado', t.versao('atendimentos', pg_temp.id(4))) \g /dev/null
select t.ok('cancela este e os seguintes, sem contar o já cancelado', atendimento_serie_salvar(pg_temp.id(3), t.dado('atendimentos', pg_temp.id(3)) || '{"situacao":"Cancelado"}', pg_temp.v(3)) = 2);
select t.ok('os de antes continuam', (select string_agg(d->>'situacao', ',') = 'Agendado,Agendado,Cancelado,Cancelado,Cancelado' from pg_temp.lista()));
select t.fora(format($f$update registros set dados = dados || '{"data":"2026-01-05"}' where id = %L$f$, pg_temp.id(1))) \g /dev/null
select t.ok('faltou é só deste', atendimento_serie_salvar(pg_temp.id(1), t.dado('atendimentos', pg_temp.id(1)) || '{"situacao":"Faltou"}', pg_temp.v(1)) = 2 and (select string_agg(d->>'situacao', ',') = 'Faltou,Agendado,Cancelado,Cancelado,Cancelado' from pg_temp.lista()));
select t.fora($f$delete from registros where colecao = 'atendimentos'$f$) \g /dev/null

\echo --- Excluir e desfazer
select atendimento_repetir(t.at(), pg_temp.dias(5)) \g /dev/null
create temp table fim as select pg_temp.id(3) as id;
select t.recusa('sem a versão, não', $$select atendimento_serie_excluir((select id from fim), null)$$, 'mudou depois');
select t.ok('exclui este e os seguintes', atendimento_serie_excluir((select id from fim), pg_temp.v(3)) = 3 and (select count(*) = 2 from pg_temp.lista()));
select atendimento_salvar('b3', t.at('{"paciente":"p2","data":"2040-02-07"}'), null) \g /dev/null
select t.ok('desfazer traz a série de volta, menos o horário ocupado', exclusao_desfazer('atendimentos', (select id from fim)) = '{"atendimentos":1,"sem_horario":1}');
select t.ok('e na mesma série', (select count(*) = 4 and count(distinct d->>'serie') = 1 from pg_temp.lista()));

\echo --- Vários dias por semana, quinzenal e mensal
select atendimento_repetir(t.at('{"paciente":"p2","hora":"17:00"}'), '{2040-03-05,2040-03-07,2040-03-12,2040-03-14}') \g /dev/null
create temp table varios as select registro as id, row_number() over (order by d->>'data') n from (select id registro, d from pg_temp.lista() where d->>'serie' like 'd%') x;
select t.ok('vários dias têm o próprio código', (select count(*) = 4 from varios));
select t.recusa('a data não muda nos seguintes', $$select atendimento_serie_salvar((select id from varios where n = 2), t.dado('atendimentos', (select id from varios where n = 2)) || '{"data":"2040-03-08"}', t.versao('atendimentos', (select id from varios where n = 2)))$$, 'só muda em um atendimento por vez');
select t.ok('o horário muda', atendimento_serie_salvar((select id from varios where n = 2), t.dado('atendimentos', (select id from varios where n = 2)) || '{"hora":"18:00"}', t.versao('atendimentos', (select id from varios where n = 2))) = 3);
select t.ok('em um só, a data muda', atendimento_salvar((select id from varios where n = 2), t.dado('atendimentos', (select id from varios where n = 2)) || '{"data":"2040-03-08"}', t.versao('atendimentos', (select id from varios where n = 2)))->'dados'->>'data' = '2040-03-08');
select t.ok('exclui todos', atendimento_serie_excluir((select id from varios where n = 1), t.versao('atendimentos', (select id from varios where n = 1))) = 4);
select t.ok('desfaz todos', exclusao_desfazer('atendimentos', (select id from varios where n = 1)) = '{"atendimentos":3,"sem_horario":0}');
select t.ok('exclui de novo', atendimento_serie_excluir((select id from varios where n = 1), t.versao('atendimentos', (select id from varios where n = 1))) = 4);
select t.ok('a cada duas semanas', atendimento_repetir(t.at('{"paciente":"p2","hora":"17:00"}'), '{2040-03-05,2040-03-19,2040-04-02}') = 3);
select t.ok('todo mês', atendimento_repetir(t.at('{"paciente":"p2","hora":"19:00"}'), '{2040-03-05,2040-04-02,2040-05-07}') = 3);
select t.ok('com o código comum', (select count(*) = 0 from pg_temp.lista() where d->>'serie' like 'd%'));
select t.fora($f$delete from registros where colecao = 'atendimentos' and dados->>'data' >= '2040-03-01'$f$) \g /dev/null

\echo --- Paciente que deixa o tratamento
select t.recusa('alta sem confirmar os atendimentos', $$select paciente_salvar('p1', t.dado('pacientes','p1') || '{"status":"Alta"}', t.versao('pacientes','p1'))$$, 'tem 4 atendimentos pela frente');
select t.recusa('nem com a conta de antes', $$select paciente_salvar('p1', t.dado('pacientes','p1') || '{"status":"Alta"}', t.versao('pacientes','p1'), 3)$$, 'tem 4 atendimentos');
select t.ok('confirmada, a alta cancela todos', paciente_salvar('p1', t.dado('pacientes','p1') || '{"status":"Alta"}', t.versao('pacientes','p1'), 4) is not null and (select bool_and(d->>'situacao' = 'Cancelado') from pg_temp.lista()));
select t.ok('os de outro paciente ficam', t.dado('atendimentos','b3')->>'situacao' = 'Agendado');
select t.ok('editar quem já teve alta não pede nada', paciente_salvar('p1', t.dado('pacientes','p1') || '{"obs":"x"}', t.versao('pacientes','p1')) is not null);

\echo --- Um e-mail por série
reset role;
update privado.ajustes set ligado = true where chave = 'avisos_email';
delete from privado.avisos;
select t.como('adm@x.com') \g /dev/null
set role authenticated;
select atendimento_repetir(t.at('{"paciente":"p2","hora":"08:00"}'), pg_temp.dias(27, '2040-03-06')) \g /dev/null
reset role;
select t.ok('27 atendimentos na fila', (select count(*) = 27 from privado.avisos));
select t.ok('viram um e-mail só', jsonb_array_length(avisos_pegar()) = 1);
