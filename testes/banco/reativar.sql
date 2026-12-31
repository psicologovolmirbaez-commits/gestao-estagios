-- O compromisso cancelado só volta para a agenda com paciente em tratamento e estagiário ativo. E o aluno do básico cancela a supervisão marcada pelo psicólogo.
\ir preparo.sql
insert into t.cadastro values
  ('atendimentos','a1',t.at('{"situacao":"Cancelado","estagiario":"e2","paciente":"p3"}')),
  ('atendimentos','a2',t.at('{"situacao":"Cancelado","estagiario":"e3","hora":"12:00"}')),
  ('atendimentos','a3',t.at('{"situacao":"Cancelado","paciente":"sumiu","hora":"14:00"}')),
  ('atendimentos','a4',t.at('{"situacao":"Cancelado","hora":"16:00"}')),
  ('atendimentos','a5',t.at('{"situacao":"Cancelado","estagiario":"e3","paciente":"p3","data":"2026-02-10"}')),
  ('supervisoes','i1',t.su('{"situacao":"Cancelada","estagiario":"e3"}')),
  ('supervisoes','i2',t.su('{"situacao":"Cancelada","hora":"12:00"}')),
  ('supervisoes','i3',t.su('{"estagiario":"e2","hora":"14:00"}')),
  ('supervisoes','i4',t.su('{"hora":"16:00"}')),
  ('supervisoes','i5',t.su('{"situacao":"Recusada","estagiario":"e3","hora":"18:00"}')),
  ('atendimentos','b1',t.at('{"situacao":"Agendado","data":"2026-02-11"}')),
  ('atendimentos','b2',t.at('{"situacao":"Realizado","data":"2026-02-12","estagiario":"e3","paciente":"p3"}')),
  ('atendimentos','b3',t.at('{"situacao":"Realizado","data":"2026-02-13","estagiario":"e3"}')),
  ('atendimentos','c1',t.at('{"data":"2040-06-10","paciente":"p2"}')),
  ('atendimentos','c2',t.at('{"data":"2040-06-11","paciente":"p2","estagiario":"e2"}')),
  ('atendimentos','c3',t.at('{"data":"2026-02-14","paciente":"p2"}')),
  ('atendimentos','c4',t.at('{"data":"2040-06-12"}'));
create function t.muda(c text, i text, o jsonb) returns jsonb language sql as $$ select case c when 'atendimentos' then atendimento_salvar(i, t.dado(c, i) || o, t.versao(c, i)) else supervisao_salvar(i, t.dado(c, i) || o, t.versao(c, i)) end -> 'dados' $$;
grant execute on function t.muda to authenticated;
update registros set dados = dados || '{"tipo":"Estágio básico"}' where colecao = 'estagiarios' and id = 'e2';
select t.como('adm@x.com') \g /dev/null
set role authenticated;

\echo --- Cancelado que ainda não passou
select t.recusa('paciente com alta', $$select atendimento_situacao('a1', 'Agendado')$$, 'não está mais em tratamento');
select t.recusa('nem pelo formulário', $$select atendimento_salvar('a1', t.dado('atendimentos','a1') || '{"situacao":"Agendado"}', t.versao('atendimentos','a1'))$$, 'não está mais em tratamento');
select t.recusa('estagiário encerrado', $$select atendimento_situacao('a2', 'Agendado')$$, 'não está mais ativo');
select t.recusa('nem pelo formulário', $$select atendimento_salvar('a2', t.dado('atendimentos','a2') || '{"situacao":"Agendado"}', t.versao('atendimentos','a2'))$$, 'não está mais ativo');
select t.recusa('paciente excluído', $$select atendimento_situacao('a3', 'Agendado')$$, 'foi excluído');
select t.ok('com os dois em dia, volta', atendimento_situacao('a4', 'Agendado')->'dados'->>'situacao' = 'Agendado');
select t.ok('anotar sem tirar de cancelado', atendimento_salvar('a1', t.dado('atendimentos','a1') || '{"obs":"x"}', t.versao('atendimentos','a1'))->'dados'->>'situacao' = 'Cancelado');
select t.ok('só com o psicólogo, volta', atendimento_salvar('a2', t.dado('atendimentos','a2') || '{"situacao":"Agendado","estagiario":""}', t.versao('atendimentos','a2'))->'dados'->>'situacao' = 'Agendado');
select t.ok('o que já passou pode ser corrigido', atendimento_situacao('a5', 'Realizado')->'dados'->>'situacao' = 'Realizado');
select t.recusa('supervisão de estagiário encerrado', $$select supervisao_salvar('i1', t.dado('supervisoes','i1') || '{"situacao":"Confirmada"}', t.versao('supervisoes','i1'))$$, 'Esta supervisão não pode voltar');
select t.ok('supervisão de estagiário ativo volta', supervisao_salvar('i2', t.dado('supervisoes','i2') || '{"situacao":"Confirmada"}', t.versao('supervisoes','i2'))->'dados'->>'situacao' = 'Confirmada');

select t.recusa('recusada de estagiário encerrado não vira confirmada', $$select t.muda('supervisoes', 'i5', '{"situacao":"Confirmada"}')$$, 'Esta supervisão não pode voltar');

\echo --- "Realizado" só porque ninguém mudou a tempo
select t.ok('com os dois em dia, remarca para a frente', t.muda('atendimentos', 'b1', '{"data":"2040-05-10"}')->>'situacao' = 'Agendado');
select t.ok('de quem saiu, cancela', atendimento_situacao('b2', 'Cancelado')->'dados'->>'situacao' = 'Cancelado');
select t.ok('marca falta', atendimento_situacao('b2', 'Faltou')->'dados'->>'situacao' = 'Faltou');
select t.ok('volta a realizado', atendimento_situacao('b2', 'Realizado')->'dados'->>'situacao' = 'Realizado');
select t.ok('corrige a data para outro dia que já passou', t.muda('atendimentos', 'b2', '{"data":"2026-02-20","hora":"09:00","obs":"x"}')->>'data' = '2026-02-20');
select t.recusa('só não vai para a frente com paciente de alta', $$select t.muda('atendimentos', 'b2', '{"data":"2040-05-11"}')$$, 'não está mais em tratamento');
select t.recusa('nem com estagiário encerrado', $$select t.muda('atendimentos', 'b3', '{"data":"2040-05-11"}')$$, 'não está mais ativo');
select t.ok('com outro estagiário, remarca', t.muda('atendimentos', 'b3', '{"data":"2040-05-11","estagiario":"e1"}')->>'situacao' = 'Agendado');

\echo --- Excluído que volta pelo Histórico
select cadastro_excluir('atendimentos', i, t.versao('atendimentos', i)) from unnest(array['c1','c2','c3','c4']) i \g /dev/null
select t.fora($f$update registros set dados = dados || '{"status":"Alta"}' where colecao = 'pacientes' and id = 'p2'$f$) \g /dev/null
select t.recusa('futuro, de paciente com alta', $$select historico_recuperar(t.hist('atendimentos','c1','excluiu'))$$, 'não está mais em tratamento');
select t.ok('o Desfazer devolve a agenda como estava', exclusao_desfazer('atendimentos', 'c2') is not null);
select historico_recuperar(t.hist('atendimentos','c3','excluiu')), historico_recuperar(t.hist('atendimentos','c4','excluiu')) \g /dev/null
select t.ok('o que já passou volta', t.dado('atendimentos','c3') is not null);
select t.ok('o futuro de quem está em dia volta', t.dado('atendimentos','c4')->>'situacao' = 'Agendado');

\echo --- O aluno do básico cancela, mas não pede
reset role; select t.como('e2@x.com') \g /dev/null
set role authenticated;
select t.recusa('a de outro aluno, não', $$select supervisao_cancelar('i4')$$, 'não pode mais ser cancelada');
select supervisao_cancelar('i3') \g /dev/null
select t.ok('cancela a própria', t.dado('supervisoes','i3')->>'situacao' = 'Cancelada');
select t.recusa('continua sem pedir', $$select supervisao_horarios(null, false)$$, 'só para o estágio específico');
reset role; select t.como('ninguem@x.com') \g /dev/null
set role authenticated;
select t.recusa('conta sem acesso', $$select supervisao_cancelar('i4')$$, 'Conta sem acesso');
