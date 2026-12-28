-- Reabrir um estágio encerrado por engano (SQL 31).
\ir preparo.sql
-- "motivo" de cada compromisso, na ordem em que a tela recebe.
create function t.motivos(i text) returns text language sql as $$ select string_agg(concat_ws('=', x->>'id', nullif(x->>'motivo', '')), ' ; ' order by n) from jsonb_array_elements(estagiario_reabertura(i)->'itens') with ordinality y(x, n) $$;
create function t.motivo(e text, i text) returns text language sql as $$ select x->>'motivo' from jsonb_array_elements(estagiario_reabertura(e)->'itens') x where x->>'id' = i $$;
create function t.encerra(i text) returns jsonb language sql as $$ select estagiario_encerrar(i, t.versao('estagiarios', i), 'Concluído', '2026-12-01', estagiario_saida(i)->>'marca')->'saida' $$;
create function t.reabre(i text, d text[] default '{}') returns jsonb language sql as $$ select estagiario_reabrir(i, t.versao('estagiarios', i), estagiario_reabertura(i)->>'marca', d) $$;
grant execute on all functions in schema t to authenticated, anon;
insert into t.cadastro values
  ('atendimentos','conj', t.at('{"data":"2040-05-09"}')), ('atendimentos','so', t.at('{"data":"2040-05-02","participa":false}')), ('atendimentos','ocup', t.at('{"data":"2040-05-03","participa":false}')),
  ('atendimentos','muda', t.at('{"data":"2040-05-04"}')), ('atendimentos','some', t.at('{"data":"2040-05-05","participa":false}')), ('atendimentos','alta', t.at('{"data":"2040-05-06","paciente":"p2","participa":false}')),
  ('atendimentos','jacanc', t.at('{"data":"2040-05-07","situacao":"Cancelado"}')), ('atendimentos','passa', t.at('{"data":"2040-05-08","participa":false}')),
  ('supervisoes','conf', t.su('{"data":"2040-05-01"}')), ('supervisoes','ped', t.su('{"data":"2040-05-10","situacao":"Pedida"}')), ('supervisoes','pedoc', t.su('{"data":"2040-05-11","situacao":"Pedida"}'));
update registros set dados = dados || '{"presentes":["e1","e2"]}' where id = 'r1';

select t.como('e1@x.com') \g /dev/null
set role authenticated;
select t.recusa('estagiário não consulta', $$select estagiario_reabertura('e3')$$, 'administrador');
select t.recusa('nem reabre', $$select estagiario_reabrir('e3', now())$$, 'administrador');
select t.como('adm@x.com') \g /dev/null
select t.recusa('estágio ativo', $$select estagiario_reabertura('e1')$$, 'não está encerrado');
select t.recusa('cadastro que não existe', $$select t.reabre('nada')$$, 'não está mais cadastrado');
select t.ok('encerramento sem registro da agenda', estagiario_reabertura('e3') = '{"marca":null,"itens":[]}');

\echo --- O que pode voltar
select t.encerra('e1') \g /dev/null
select t.como('e1@x.com') \g /dev/null
select t.ok('quem foi encerrado perde o acesso', meu_papel() is null);
select t.como('adm@x.com') \g /dev/null
select t.ok('tudo pode voltar, em ordem de data', t.motivos('e1') = 'r1 ; conf ; so ; ocup ; muda ; some ; alta ; passa ; conj ; ped ; pedoc');
select t.ok('o que já estava cancelado antes não entra', t.motivos('e1') !~ 'jacanc');
select t.encerra('e2') \g /dev/null
select estagiario_reabertura('e1')->>'marca' as marca \gset
select atendimento_salvar('novo', t.at('{"data":"2040-05-03","hora":"10:30","estagiario":"","psicologo":"Outra Pessoa"}'), null),
  atendimento_salvar('muda', t.dado('atendimentos','muda') || '{"hora":"15:00"}', t.versao('atendimentos','muda')), cadastro_excluir('atendimentos', 'some', t.versao('atendimentos','some')),
  paciente_salvar('p2', t.dado('pacientes','p2') || '{"status":"Alta"}', t.versao('pacientes','p2')), atendimento_salvar('novo2', t.at('{"data":"2040-05-11","estagiario":""}'), null) \g /dev/null
select t.fora($f$update historico set antes = antes || '{"data":"2026-05-08"}', depois = depois || '{"data":"2026-05-08"}' where registro = 'passa' and acao = 'alterou'$f$), t.fora($f$update registros set dados = dados || '{"data":"2026-05-08"}' where id = 'passa'$f$) \g /dev/null
select t.recusa('confirmação antiga não vale se a agenda mudou', format($$select estagiario_reabrir('e1', t.versao('estagiarios','e1'), %L, '{atendimentos/so}')$$, :'marca'), 'A agenda mudou');
select t.recusa('nem sem confirmação', $$select estagiario_reabrir('e1', t.versao('estagiarios','e1'))$$, 'A agenda mudou');
select t.ok('ocupado diz com quem', t.motivo('e1','ocup') ~ '^Conflito de horário: P1 já tem atendimento com Outra Pessoa');
select t.ok('alterado', t.motivo('e1','muda') = 'Foi alterado depois do encerramento.');
select t.ok('excluído', t.motivo('e1','some') = 'Foi excluído depois do encerramento.');
select t.ok('paciente com alta', t.motivo('e1','alta') = 'O paciente não está mais em tratamento.');
select t.ok('data passada', t.motivo('e1','passa') = 'A data já passou.');
select t.ok('pedido de supervisão em horário ocupado', t.motivo('e1','pedoc') ~ 'Conflito de horário');
select t.ok('a saída de outro estagiário não prende a reunião', t.motivo('e1','r1') = '');
select t.ok('o que não pode voltar também fica em ordem de data', (select array_agg(x->>'data' order by n) = array_agg(x->>'data' order by x->>'data') from jsonb_array_elements(estagiario_reabertura('e1')->'itens') with ordinality y(x, n)));

\echo --- Reabrir
select t.recusa('devolver o que não pode', $$select t.reabre('e1', '{atendimentos/so,atendimentos/ocup}')$$, 'não pode voltar');
select t.recusa('devolver o que não é dele', $$select t.reabre('e1', '{atendimentos/novo}')$$, 'não pode voltar');
select t.ok('e nada muda quando recusa', t.dado('atendimentos','so')->>'situacao' = 'Cancelado' and t.dado('estagiarios','e1')->>'status' = 'Concluído');
select t.recusa('tela desatualizada', $$select estagiario_reabrir('e1', '2020-01-01', estagiario_reabertura('e1')->>'marca')$$, 'mudou depois');
select t.ok('reabre e devolve só o escolhido', t.reabre('e1', '{atendimentos/so,atendimentos/conj,supervisoes/ped,reunioes/r1}') @> '{"voltaram":4,"dados":{"status":"Ativo","encerrado":"","nome":"Um"}}');
select t.ok('cancelado volta a agendado, com o estagiário', t.dado('atendimentos','so') = t.modelo('atendimentos') || t.at('{"data":"2040-05-02","participa":false}'));
select t.ok('em conjunto volta a ter o estagiário', t.dado('atendimentos','conj')->>'estagiario' = 'e1');
select t.ok('pedido volta a esperar resposta', t.dado('supervisoes','ped')->>'situacao' = 'Pedida');
select t.ok('na reunião volta só este nome', t.dado('reunioes','r1')->'presentes' = '["e1"]');
select t.ok('o que não foi escolhido fica como estava', t.dado('supervisoes','conf')->>'situacao' = 'Cancelada');
select t.ok('o ocupado continua cancelado e quem ocupou fica', t.dado('atendimentos','ocup')->>'situacao' = 'Cancelado' and t.dado('atendimentos','novo')->>'situacao' = 'Agendado');
select t.ok('data passada não vira hora realizada', t.dado('atendimentos','passa')->>'situacao' = 'Cancelado');
select t.ok('a remarcação fica', t.dado('atendimentos','muda') @> '{"hora":"15:00","estagiario":""}');
select t.recusa('reabrir duas vezes', $$select t.reabre('e1')$$, 'não está encerrado');
select t.ok('o outro estagiário também volta para a reunião', t.reabre('e2', '{reunioes/r1}')->>'voltaram' = '1' and t.dado('reunioes','r1')->'presentes' = '["e1","e2"]');
select t.como('e1@x.com') \g /dev/null
select t.ok('e o acesso volta', meu_papel() = 'estagiario');
select t.como('adm@x.com') \g /dev/null

\echo --- Só o último encerramento
select t.encerra('e1') \g /dev/null
select t.ok('compromisso cancelado no encerramento anterior não reaparece', t.motivos('e1') !~ 'conf' and t.motivos('e1') ~ 'so');
select estagiario_salvar('e1', t.dado('estagiarios','e1') || '{"status":"Afastado","encerrado":"2026-11-01"}', t.versao('estagiarios','e1')) \g /dev/null
select t.ok('corrigir a situação de quem saiu não perde a lista', t.motivos('e1') ~ 'so');
select estagiario_salvar('e1', t.dado('estagiarios','e1') || '{"clinica":"Cachoeirinha"}', t.versao('estagiarios','e1')) \g /dev/null
select t.ok('estagiário em outra clínica', t.motivo('e1','so') = 'O estagiário mudou de clínica.');
select estagiario_novo_estagio('e1', 'e1b', 'Estágio básico', 'Canoas') \g /dev/null
select t.recusa('quem já abriu outro estágio não reabre o antigo', $$select estagiario_reabertura('e1')$$, 'outro estágio em aberto');
