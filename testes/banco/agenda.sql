-- E-mail único e serviços da agenda (SQL 20 e 21). Cada linha "ok" é uma regra conferida; a primeira falha interrompe tudo.
\pset format unaligned
\pset tuples_only on
\set ON_ERROR_STOP 1
insert into privado.administradores values ('adm@x.com');
update privado.ajustes set ligado = true;
insert into public.politicas values (1, repeat('x', 300), now(), 'adm');

create schema t; grant usage on schema t to authenticated;
create function t.como(e text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', md5(e)::uuid, 'email', e, 'app_metadata', '{"providers":["google"]}'::jsonb)::text, false) $$;
create function t.ok(nome text, certo boolean) returns text language plpgsql as $$
begin if certo is not true then raise exception 'FALHOU: %', nome; end if; return 'ok  ' || nome; end $$;
-- Confere que o comando é recusado, e com o aviso esperado.
create function t.recusa(nome text, comando text, aviso text) returns text language plpgsql as $$
declare m text; begin
  begin execute comando; exception when others then m := sqlerrm; end;
  if m is null then raise exception 'FALHOU: % (foi aceito)', nome; end if;
  if m !~ aviso then raise exception 'FALHOU: % (aviso: %)', nome, m; end if;
  return 'ok  ' || nome; end $$;
create function t.at(o jsonb default '{}') returns jsonb language sql as $$
  select '{"clinica":"Canoas","paciente":"p1","estagiario":"e1","data":"2040-01-10","hora":"10:00","duracao":50,"psicologo":"Volmir Baez","participa":true,"situacao":"Agendado","obs":""}'::jsonb || o $$;
create function t.su(o jsonb default '{}') returns jsonb language sql as $$
  select '{"clinica":"Canoas","estagiario":"e1","data":"2040-02-10","hora":"10:00","duracao":50,"forma":"Presencial","situacao":"Confirmada","obs":"","resposta":""}'::jsonb || o $$;
create function t.dado(c text, i text) returns jsonb language sql security definer as $$ select dados from public.registros where colecao = c and id = i $$;
create function t.versao(c text, i text) returns timestamptz language sql security definer as $$ select atualizado_em from public.registros where colecao = c and id = i $$;

grant execute on all functions in schema t to authenticated, anon;

insert into registros (colecao, id, dados) values
  ('estagiarios','e1','{"nome":"Um","email":"e1@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico"}'),
  ('estagiarios','e2','{"nome":"Dois","email":"e2@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico"}'),
  ('estagiarios','e3','{"nome":"Três","email":"e3@x.com","status":"Concluído","clinica":"Canoas","tipo":"Estágio básico"}'),
  ('estagiarios','e4','{"nome":"Quatro","email":"e4@x.com","status":"Ativo","clinica":"Cachoeirinha","tipo":"Estágio específico"}'),
  ('pacientes','p1','{"nome":"P1","clinica":"Canoas","status":"Em tratamento","inicio":"2026-01-01"}'),
  ('pacientes','p2','{"nome":"P2","clinica":"Canoas","status":"Em tratamento","inicio":"2026-01-01"}'),
  ('pacientes','p3','{"nome":"P3","clinica":"Canoas","status":"Alta","inicio":"2026-01-01"}'),
  ('pacientes','p4','{"nome":"P4","clinica":"Cachoeirinha","status":"Em tratamento","inicio":"2026-01-01"}'),
  ('pacientes','p5','{"nome":"P5","clinica":"Canoas","status":"Em tratamento","inicio":""}'),
  ('reunioes','r1','{"tipo":"Semanal","clinica":"Canoas","data":"2040-03-01","hora":"14:00","pauta":"x","presentes":["e1"]}');
insert into aceites (email, estagiario, versao, confirmou_envio, aceitou_politica) values ('e1@x.com','e1',1,true,true), ('e2@x.com','e2',1,true,true);

\echo --- E-mail único
select t.como('adm@x.com') \g /dev/null
set role authenticated;
select t.recusa('e-mail repetido em outra ficha, com maiúsculas e espaço', $$insert into registros (colecao, id, dados) values ('estagiarios','e9','{"nome":"X","email":" E1@X.com "}')$$, 'registros_email_unico');
select t.recusa('trocar o e-mail para um já usado', $$update registros set dados = dados || '{"email":"e1@x.com"}' where colecao='estagiarios' and id='e2'$$, 'registros_email_unico');
insert into registros (colecao, id, dados) values ('estagiarios','v1','{"nome":"Sem e-mail","email":""}'), ('estagiarios','v2','{"nome":"Sem e-mail 2","email":""}');
select t.ok('duas fichas sem e-mail são aceitas', true);
delete from registros where colecao = 'estagiarios' and id in ('v1','v2');

\echo --- Quem pode
reset role; select t.como('e1@x.com') \g /dev/null
set role authenticated;
select t.recusa('estagiário não grava atendimento', 'select atendimento_salvar(''a1'', t.at(), null)', 'Só o administrador');
select t.recusa('estagiário não muda situação', 'select atendimento_situacao(''a1'', ''Faltou'')', 'Só o administrador');
select t.recusa('estagiário não grava supervisão', 'select supervisao_salvar(''s1'', t.su(), null)', 'Só o administrador');
select t.recusa('estagiário não confirma supervisão', 'select supervisao_responder(''s1'', ''Confirmada'', '''')', 'Só o administrador');
select t.recusa('regras internas ficam fechadas', 'select privado.choque(''atendimentos'', ''a1'', t.at())', 'permission denied');
reset role; grant usage on schema t to anon; set role anon;
select t.recusa('sem login não grava', 'select atendimento_salvar(''a1'', t.at(), null)', 'permission denied');
reset role; select t.como('adm@x.com') \g /dev/null
set role authenticated;

\echo --- Atendimento: cadastros e campos
select t.recusa('paciente inexistente', $$select atendimento_salvar('a1', t.at('{"paciente":"nada"}'), null)$$, 'paciente cadastrado');
select t.recusa('paciente com alta', $$select atendimento_salvar('a1', t.at('{"paciente":"p3"}'), null)$$, 'em tratamento');
select t.recusa('paciente de outra clínica', $$select atendimento_salvar('a1', t.at('{"paciente":"p4"}'), null)$$, 'paciente não é desta');
select t.recusa('paciente sem início', $$select atendimento_salvar('a1', t.at('{"paciente":"p5"}'), null)$$, 'início do tratamento na ficha de P5');
select t.recusa('antes do início do tratamento', $$select atendimento_salvar('a1', t.at('{"data":"2025-12-31"}'), null)$$, 'anterior ao início do tratamento, 01/01/2026');
select t.recusa('estagiário inexistente', $$select atendimento_salvar('a1', t.at('{"estagiario":"nada"}'), null)$$, 'não está mais cadastrado');
select t.recusa('estagiário que já concluiu', $$select atendimento_salvar('a1', t.at('{"estagiario":"e3"}'), null)$$, 'estagiários ativos');
select t.recusa('estagiário de outra clínica', $$select atendimento_salvar('a1', t.at('{"estagiario":"e4"}'), null)$$, 'estagiário não é desta');
select t.recusa('clínica inválida', $$select atendimento_salvar('a1', t.at('{"clinica":"Outra"}'), null)$$, 'clínica');
select t.recusa('data que não existe', $$select atendimento_salvar('a1', t.at('{"data":"2040-02-31"}'), null)$$, 'Confira a data');
select t.recusa('horário inválido', $$select atendimento_salvar('a1', t.at('{"hora":"25:99"}'), null)$$, 'Confira o horário');
select t.recusa('duração zero', $$select atendimento_salvar('a1', t.at('{"duracao":0}'), null)$$, 'maior que zero');
select t.recusa('duração em texto', $$select atendimento_salvar('a1', t.at('{"duracao":"50"}'), null)$$, 'maior que zero');
select t.recusa('situação inventada', $$select atendimento_salvar('a1', t.at('{"situacao":"X"}'), null)$$, 'situação');
select t.recusa('sem psicólogo', $$select atendimento_salvar('a1', t.at('{"psicologo":" "}'), null)$$, 'psicólogo');
select t.recusa('dados nulos', $$select atendimento_salvar('a1', null, null)$$, 'Confira os dados');

\echo --- Atendimento: gravação e choque de horário
select t.ok('grava um atendimento válido', atendimento_salvar('a1', t.at('{"extra":"x","situacao":"Realizado"}'), null)->'dados' = t.at());
select t.ok('campo desconhecido fica de fora e a situação sai do horário', t.dado('atendimentos','a1') = t.at());
select t.ok('atendimento passado entra como Realizado', atendimento_salvar('a0', t.at('{"data":"2026-01-05"}'), null)->'dados'->>'situacao' = 'Realizado');
select t.recusa('mesmo paciente no mesmo horário', $$select atendimento_salvar('a2', t.at('{"estagiario":"e2","participa":false,"hora":"10:30"}'), null)$$, 'Conflito de horário: P1 já tem atendimento com Um e Volmir Baez em 10/01/2040, das 10:00 às 10:50, em Canoas');
select t.recusa('mesmo estagiário no mesmo horário', $$select atendimento_salvar('a2', t.at('{"paciente":"p2","participa":false,"hora":"09:30"}'), null)$$, 'Um já está no atendimento de P1');
select t.recusa('mesmo psicólogo no mesmo horário', $$select atendimento_salvar('a2', t.at('{"paciente":"p2","estagiario":"","hora":"10:49"}'), null)$$, 'Volmir Baez já está');
select t.recusa('menos de 20 minutos entre as clínicas', $$select atendimento_salvar('a2', t.at('{"clinica":"Cachoeirinha","paciente":"p4","estagiario":"","hora":"11:09"}'), null)$$, 'Intervalo curto entre as clínicas');
select t.ok('20 minutos entre as clínicas bastam', atendimento_salvar('a3', t.at('{"clinica":"Cachoeirinha","paciente":"p4","estagiario":"","hora":"11:10"}'), null) is not null);
select t.ok('outro estagiário sem o psicólogo cabe no mesmo horário', atendimento_salvar('a4', t.at('{"paciente":"p2","estagiario":"e2","participa":false}'), null) is not null);
select t.ok('começar no fim do outro vale', atendimento_salvar('a5', t.at('{"hora":"10:50","estagiario":"e1","participa":false}'), null) is not null);
select t.ok('cancelado não ocupa', atendimento_salvar('a6', t.at('{"situacao":"Cancelado"}'), null) is not null);

\echo --- Atendimento: edição e situação
select t.recusa('novo com código que já existe', $$select atendimento_salvar('a1', t.at(), null)$$, 'mudou depois que você abriu');
select t.recusa('tela desatualizada não sobrescreve', $$select atendimento_salvar('a1', t.at(), '2020-01-01')$$, 'mudou depois que você abriu');
select t.ok('editar com a versão certa', atendimento_salvar('a1', t.at('{"obs":"ok"}'), t.versao('atendimentos','a1'))->'dados'->>'obs' = 'ok');
select t.recusa('voltar de Cancelado confere o horário', $$select atendimento_situacao('a6', 'Agendado')$$, 'Conflito de horário');
select t.ok('Faltou troca só a situação', atendimento_situacao('a1', 'Faltou')->'dados' = t.at('{"obs":"ok","situacao":"Faltou"}'));
select t.recusa('situação de atendimento inexistente', $$select atendimento_situacao('nada', 'Faltou')$$, 'não existe mais');
update registros set dados = dados || '{"status":"Alta"}' where colecao = 'pacientes' and id = 'p1';
update registros set dados = dados || '{"status":"Concluído"}' where colecao = 'estagiarios' and id = 'e1';
select t.ok('quem já estava no atendimento continua podendo', atendimento_salvar('a1', t.at('{"obs":"depois da alta"}'), t.versao('atendimentos','a1')) is not null);
delete from registros where colecao = 'atendimentos' and id = 'a1';
select t.ok('desfazer a exclusão funciona, mesmo com alta', atendimento_salvar('a1', t.at(), null) is not null);
select t.recusa('mas um novo atendimento não', $$select atendimento_salvar('a7', t.at('{"data":"2040-05-01"}'), null)$$, 'ativos|em tratamento');
update registros set dados = dados || '{"status":"Em tratamento"}' where colecao = 'pacientes' and id = 'p1';
update registros set dados = dados || '{"status":"Ativo"}' where colecao = 'estagiarios' and id = 'e1';

\echo --- Supervisão
select t.recusa('sem estagiário', $$select supervisao_salvar('s1', t.su('{"estagiario":""}'), null)$$, 'Escolha o estagiário');
select t.recusa('forma inválida', $$select supervisao_salvar('s1', t.su('{"forma":"Carta"}'), null)$$, 'forma');
select t.recusa('no horário de um atendimento', $$select supervisao_salvar('s1', t.su('{"data":"2040-01-10"}'), null)$$, 'já está no atendimento de');
select t.recusa('no horário de uma reunião', $$select supervisao_salvar('s1', t.su('{"data":"2040-03-01","hora":"14:59"}'), null)$$, 'na reunião semanal');
select t.ok('confirmada em horário livre', supervisao_salvar('s1', t.su(), null)->'dados' = t.su());
select t.recusa('atendimento no horário da supervisão', $$select atendimento_salvar('a8', t.at('{"data":"2040-02-10"}'), null)$$, 'na supervisão de Um');
insert into registros (colecao, id, dados) values ('supervisoes','s2', t.su('{"situacao":"Pedida","hora":"15:00"}')), ('supervisoes','s3', t.su('{"situacao":"Pedida","hora":"10:20","estagiario":"e2"}')), ('supervisoes','s4', t.su('{"situacao":"Pedida","hora":"16:00","estagiario":"e2"}'));
select t.recusa('confirmar pedido que ficou em choque', $$select supervisao_responder('s3', 'Confirmada', '')$$, 'Volmir Baez já está na supervisão de Um');
select t.ok('recusar em choque funciona', supervisao_responder('s3', 'Recusada', ' outro dia ')->'dados'->>'resposta' = 'outro dia');
select t.recusa('responder duas vezes', $$select supervisao_responder('s3', 'Confirmada', '')$$, 'já foi respondido');
select t.recusa('resposta inválida', $$select supervisao_responder('s4', 'Cancelada', '')$$, 'Confirme ou recuse');
select t.ok('confirma o pedido', supervisao_responder('s4', 'Confirmada', '')->'dados'->>'situacao' = 'Confirmada');

\echo --- Estagiário cancela enquanto a tela do psicólogo está aberta
select t.versao('supervisoes','s2') as v \gset
reset role; select t.como('e1@x.com') \g /dev/null
set role authenticated;
select supervisao_cancelar('s2') \g /dev/null
reset role; select t.como('adm@x.com') \g /dev/null
set role authenticated;
select t.recusa('confirmar não desfaz o cancelamento', $$select supervisao_responder('s2', 'Confirmada', '')$$, 'foi cancelado');
select t.recusa('nem salvar pelo formulário antigo', format($$select supervisao_salvar('s2', t.su('{"hora":"15:00"}'), %L)$$, :'v'), 'mudou depois');
select t.ok('continua cancelada', t.dado('supervisoes','s2')->>'situacao' = 'Cancelada');
select t.ok('o histórico registra quem gravou', (select quem from historico where colecao = 'supervisoes' and registro = 's4' order by id desc limit 1) = 'adm@x.com');
