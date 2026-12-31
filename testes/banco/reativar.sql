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
  ('supervisoes','i4',t.su('{"hora":"16:00"}'));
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
