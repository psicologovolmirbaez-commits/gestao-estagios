-- E-mail único e serviços da agenda. Cada linha "ok" é uma regra conferida; a primeira falha interrompe tudo.
\ir preparo.sql
\echo --- E-mail único
select t.como('adm@x.com') \g /dev/null
set role authenticated;
select t.recusa('e-mail repetido em outra ficha, com maiúsculas e espaço', $$select t.fora($f$insert into t.cadastro values ('estagiarios','e9','{"nome":"X","email":" E1@X.com "}')$f$)$$, 'registros_email_unico');
select t.recusa('cadastro incompleto não entra nem por fora', $$select t.fora($f$insert into registros (colecao, id, dados) values ('pacientes','x','{"nome":"X"}')$f$)$$, 'formato atual');
select t.recusa('nem com campo que não existe', $$select t.fora($f$update registros set dados = dados || '{"grupo":"A"}' where id = 'e1'$f$)$$, 'formato atual');
select t.recusa('trocar o e-mail para um já usado', $$select t.fora($f$update registros set dados = dados || '{"email":"e1@x.com"}' where colecao='pessoas' and id='e2'$f$)$$, 'registros_email_unico');
select t.fora($f$insert into t.cadastro values ('estagiarios','v1','{"nome":"Sem e-mail","email":""}'), ('estagiarios','v2','{"nome":"Sem e-mail 2","email":""}')$f$) \g /dev/null
select t.ok('duas fichas sem e-mail são aceitas', true);
select t.fora($f$delete from registros where colecao in ('estagiarios','pessoas') and id in ('v1','v2')$f$) \g /dev/null

\echo --- Quem pode
reset role; select t.como('e1@x.com') \g /dev/null
set role authenticated;
select t.recusa('estagiário não grava atendimento', 'select atendimento_salvar(''a1'', t.at(), null)', 'Só o administrador');
select t.recusa('estagiário não muda situação', 'select atendimento_situacao(''a1'', ''Faltou'', null)', 'Só o administrador');
select t.recusa('estagiário não grava supervisão', 'select supervisao_salvar(''s1'', t.su(), null)', 'Só o administrador');
select t.recusa('estagiário não confirma supervisão', 'select supervisao_responder(''s1'', ''Confirmada'', '''', null)', 'Só o administrador');
select t.recusa('regras internas ficam fechadas', 'select privado.choque(''atendimentos'', ''a1'', t.at())', 'permission denied');
reset role; grant usage on schema t to anon; set role anon;
select t.recusa('sem login não grava', 'select atendimento_salvar(''a1'', t.at(), null)', 'permission denied');
reset role; select t.como('adm@x.com') \g /dev/null
set role authenticated;

\echo --- Atendimento: cadastros e campos
select t.recusa('paciente inexistente', $$select atendimento_salvar('a1', t.at('{"paciente":"nada"}'), null)$$, 'paciente cadastrado');
select t.recusa('paciente com alta', $$select atendimento_salvar('a1', t.at('{"paciente":"p3"}'), null)$$, 'em tratamento');
select t.recusa('paciente de outra clínica', $$select atendimento_salvar('a1', t.at('{"paciente":"p4"}'), null)$$, 'paciente não é desta');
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
select t.recusa('menos de 1 hora entre as clínicas', $$select atendimento_salvar('a2', t.at('{"clinica":"Cachoeirinha","paciente":"p4","estagiario":"","hora":"11:49"}'), null)$$, 'deixe pelo menos 60 minutos');
select t.ok('1 hora entre as clínicas bastam', atendimento_salvar('a3', t.at('{"clinica":"Cachoeirinha","paciente":"p4","estagiario":"","hora":"11:50"}'), null) is not null);
select t.ok('outro estagiário sem o psicólogo cabe no mesmo horário', atendimento_salvar('a4', t.at('{"paciente":"p2","estagiario":"e2","participa":false}'), null) is not null);
select t.ok('começar no fim do outro vale', atendimento_salvar('a5', t.at('{"hora":"10:50","estagiario":"e1","participa":false}'), null) is not null);
select t.ok('cancelado não ocupa', atendimento_salvar('a6', t.at('{"situacao":"Cancelado"}'), null) is not null);

\echo --- Atendimento: edição e situação
select t.recusa('novo com código que já existe', $$select atendimento_salvar('a1', t.at(), null)$$, 'mudou depois que você abriu');
select t.recusa('tela desatualizada não sobrescreve', $$select atendimento_salvar('a1', t.at(), '2020-01-01')$$, 'mudou depois que você abriu');
select t.ok('editar com a versão certa', atendimento_salvar('a1', t.at('{"obs":"ok"}'), t.versao('atendimentos','a1'))->'dados'->>'obs' = 'ok');
select t.recusa('voltar de Cancelado confere o horário', $$select atendimento_situacao('a6', 'Agendado', t.versao('atendimentos', 'a6'))$$, 'Conflito de horário');
select t.ok('Faltou troca só a situação', atendimento_situacao('a0', 'Faltou', t.versao('atendimentos', 'a0'))->'dados' = t.at('{"data":"2026-01-05","situacao":"Faltou"}'));
select t.recusa('ninguém falta antes da hora', $$select atendimento_situacao('a1', 'Faltou', t.versao('atendimentos', 'a1'))$$, 'a partir do horário');
select t.recusa('nem pelo formulário', $$select atendimento_salvar('a1', t.at('{"situacao":"Faltou"}'), t.versao('atendimentos','a1'))$$, 'a partir do horário');
select t.recusa('situação de atendimento inexistente', $$select atendimento_situacao('nada', 'Faltou', t.versao('atendimentos', 'nada'))$$, 'não existe mais');
select t.fora($f$update registros set dados = dados || '{"status":"Alta"}' where colecao = 'pacientes' and id = 'p1'$f$) \g /dev/null
select t.fora($f$update registros set dados = dados || '{"status":"Concluído","encerrado":"2026-06-01"}' where colecao = 'estagiarios' and id = 'e1'$f$) \g /dev/null
select t.ok('quem já estava no atendimento continua podendo', atendimento_salvar('a1', t.at('{"obs":"depois da alta"}'), t.versao('atendimentos','a1')) is not null);
select t.fora($f$delete from registros where colecao = 'atendimentos' and id = 'a1'$f$) \g /dev/null
select t.recusa('o que foi excluído não volta pelo formulário', $$select atendimento_salvar('a1', t.at(), null)$$, 'ativos|em tratamento');
select t.ok('volta por desfazer, mesmo com alta', exclusao_desfazer('atendimentos', 'a1') is not null and t.dado('atendimentos','a1')->>'paciente' = 'p1');
select t.recusa('mas um novo atendimento não', $$select atendimento_salvar('a7', t.at('{"data":"2040-05-01"}'), null)$$, 'ativos|em tratamento');
select t.fora($f$update registros set dados = dados || '{"status":"Em tratamento"}' where colecao = 'pacientes' and id = 'p1'$f$) \g /dev/null
select t.fora($f$update registros set dados = dados || '{"status":"Ativo","encerrado":""}' where colecao = 'estagiarios' and id = 'e1'$f$) \g /dev/null

\echo --- Supervisão
select t.recusa('sem estagiário', $$select supervisao_salvar('s1', t.su('{"estagiario":""}'), null)$$, 'Escolha o estagiário');
select t.recusa('forma inválida', $$select supervisao_salvar('s1', t.su('{"forma":"Carta"}'), null)$$, 'forma');
select t.recusa('no horário de um atendimento', $$select supervisao_salvar('s1', t.su('{"data":"2040-01-10"}'), null)$$, 'já está no atendimento de');
select t.ok('reunião não impede a supervisão', supervisao_salvar('sr', t.su('{"data":"2040-03-01","hora":"14:30"}'), null)->'dados'->>'situacao' = 'Confirmada');
select t.ok('confirmada em horário livre', supervisao_salvar('s1', t.su(), null)->'dados' = t.su());
select t.recusa('atendimento no horário da supervisão', $$select atendimento_salvar('a8', t.at('{"data":"2040-02-10"}'), null)$$, 'na supervisão de Um');
select t.fora($f$insert into t.cadastro values ('supervisoes','s2', t.su('{"situacao":"Pedida","hora":"15:00"}')), ('supervisoes','s3', t.su('{"situacao":"Pedida","hora":"10:20","estagiario":"e2"}')), ('supervisoes','s4', t.su('{"situacao":"Pedida","hora":"16:00","estagiario":"e2"}'))$f$) \g /dev/null
select t.recusa('confirmar pedido que ficou em choque', $$select supervisao_responder('s3', 'Confirmada', '', t.versao('supervisoes', 's3'))$$, 'Volmir Baez já está na supervisão de Um');
select t.ok('recusar em choque funciona', supervisao_responder('s3', 'Recusada', ' outro dia ', t.versao('supervisoes', 's3'))->'dados'->>'resposta' = 'outro dia');
select t.recusa('responder duas vezes', $$select supervisao_responder('s3', 'Confirmada', '', t.versao('supervisoes', 's3'))$$, 'já foi respondido');
select t.recusa('resposta inválida', $$select supervisao_responder('s4', 'Cancelada', '', t.versao('supervisoes', 's4'))$$, 'Confirme ou recuse');
select t.ok('confirma o pedido', supervisao_responder('s4', 'Confirmada', '', t.versao('supervisoes', 's4'))->'dados'->>'situacao' = 'Confirmada');

\echo --- Estagiário cancela enquanto a tela do psicólogo está aberta
select t.versao('supervisoes','s2') as v \gset
reset role; select t.como('e1@x.com') \g /dev/null
set role authenticated;
select supervisao_cancelar('s2', t.versao('supervisoes', 's2')) \g /dev/null
reset role; select t.como('adm@x.com') \g /dev/null
set role authenticated;
select t.recusa('confirmar não desfaz o cancelamento', $$select supervisao_responder('s2', 'Confirmada', '', t.versao('supervisoes', 's2'))$$, 'foi cancelado');
select t.recusa('nem salvar pelo formulário antigo', format($$select supervisao_salvar('s2', t.su('{"hora":"15:00"}'), %L)$$, :'v'), 'mudou depois');
select t.ok('continua cancelada', t.dado('supervisoes','s2')->>'situacao' = 'Cancelada');
select t.ok('o histórico registra quem gravou', (select quem from historico where colecao = 'supervisoes' and registro = 's4' order by id desc limit 1) = 'adm@x.com');

\echo --- Horários livres para o estagiário, com o psicólogo na outra clínica das 12:00 às 12:50
reset role; select t.como('adm@x.com') \g /dev/null
set role authenticated;
select atendimento_salvar('l1', t.at('{"clinica":"Cachoeirinha","paciente":"p4","estagiario":"","data":"2040-05-08","hora":"12:00"}'), null) \g /dev/null
reset role;
create temp table livre as select o.online, to_char(l.ini, 'HH24:MI') as hora from (values (false), (true)) o(online), privado.livres('e1', '2040-05-08', '2040-05-08', o.online) l;
select t.ok('presencial: só com 1 hora antes e depois', (select array_agg(hora order by hora) from livre where not online and hora between '09:30' and '14:30') = '{09:30,10:00,14:00,14:30}');
select t.ok('on-line: não exige deslocamento', exists (select 1 from livre where online and hora = '13:00') and not exists (select 1 from livre where online and hora = '12:30'));

\echo --- Reunião não impede, mas o aluno não recebe o horário dela como livre
insert into t.cadastro values ('reunioes','rl1','{"tipo":"Semanal","clinica":"Canoas","data":"2040-05-09","hora":"09:00","pauta":"x","presentes":["e1"]}'),
  ('reunioes','rl2','{"tipo":"Semanal","clinica":"Canoas","data":"2040-05-09","hora":"14:00","duracao":120,"pauta":"x","presentes":[]}');
select t.ok('sem duração conta 1 hora; com duração, o que foi informado', (select array_agg(to_char(ini, 'HH24:MI') order by ini) from privado.livres('e1', '2040-05-09', '2040-05-09', false) where ini::time between '08:00' and '10:30' or ini::time between '13:00' and '16:30') = '{08:00,10:00,10:30,13:00,16:00,16:30}');
select t.como('e1@x.com') \g /dev/null
set role authenticated;
select t.ok('a agenda do aluno traz a duração', (select jsonb_agg(r->'duracao' order by r->>'data') from jsonb_array_elements(minha_semana('2040-05-07')->'reunioes') r) = '[""]');
