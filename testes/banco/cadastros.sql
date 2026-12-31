-- Serviços dos demais cadastros e fim da gravação direta.
\ir preparo.sql
create function t.pa(o jsonb default '{}') returns jsonb language sql as $$ select '{"nome":"Novo","clinica":"Canoas","psicologo":"Volmir Baez","inicio":"2026-01-01","status":"Em tratamento","obs":""}'::jsonb || o $$;
create function t.es(o jsonb default '{}') returns jsonb language sql as $$ select '{"nome":"Nova","email":"nova@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f0"}'::jsonb || o $$;
create function t.re(o jsonb default '{}') returns jsonb language sql as $$ select '{"tipo":"Semanal","clinica":"Canoas","data":"2040-04-01","hora":"","duracao":"","pauta":"Casos","presentes":["e1"],"encaminhamentos":""}'::jsonb || o $$;
create function t.li(o jsonb default '{}') returns jsonb language sql as $$ select '{"titulo":"Livro","formato":"Livro","autor":"","abordagem":"TCC","para":"Todos","prazo":"","assunto":"Outro","link":"","obs":""}'::jsonb || o $$;
create function t.cp(c text, i text, d jsonb) returns jsonb language sql as $$ select jsonb_build_object('colecao', c, 'id', i, 'dados', d) $$;
grant usage on schema t to anon; grant execute on all functions in schema t to authenticated, anon;
insert into storage.objects (bucket_id, name) values ('materiais', 'arq1');

\echo --- Gravação direta fechada
select t.como('adm@x.com') \g /dev/null
set role authenticated;
select t.recusa('administrador não inclui direto na tabela', $$insert into registros (colecao, id, dados) values ('pacientes','x','{}')$$, 'permission denied');
select t.recusa('nem altera', $$update registros set dados = '{}'$$, 'permission denied');
select t.recusa('nem exclui', $$delete from registros$$, 'permission denied');
select t.ok('mas continua lendo', (select count(*) > 0 from registros));

\echo --- Quem pode
reset role; select t.como('e1@x.com') \g /dev/null
set role authenticated;
select t.recusa('estagiário: ' || f, 'select ' || f, 'Só o administrador') from unnest(array[
  $$estagiario_salvar('e1', t.es(), null)$$, $$faculdade_salvar('f1', '{}', null)$$, $$paciente_salvar('p1', t.pa(), null)$$, $$reuniao_salvar('r1', t.re(), null)$$, $$estudo_salvar('l1', t.li(), null)$$,
  $$supervisao_regra_salvar('{}', null)$$, $$estagiario_autorizar('e1')$$, $$estagiario_recusar('e1')$$, $$paciente_transferir('p1', 'Cachoeirinha', '2026-01-01')$$, $$cadastro_excluir('pacientes', 'p1', now())$$,
  $$exclusao_desfazer('pacientes', 'p1')$$, $$historico_recuperar(1)$$, $$copia_restaurar('[]')$$, $$estagiario_saida('e1')$$, $$estagiario_encerrar('e1', now(), 'Concluído', '2026-01-01')$$]) f;
select t.recusa('regras internas ficam fechadas', $$select privado.salvar('pacientes', 'p1', '{}', null)$$, 'permission denied');
reset role; set role anon;
select t.recusa('sem login não grava', $$select paciente_salvar('p1', t.pa(), null)$$, 'permission denied');
reset role; select t.como('adm@x.com') \g /dev/null
set role authenticated;

\echo --- Ficha do estagiário
select t.recusa('sem nome', $$select estagiario_salvar('n1', t.es('{"nome":" "}'), null)$$, 'Preencha o campo "Nome"');
select t.recusa('e-mail repetido', $$select estagiario_salvar('n1', t.es('{"email":"E1@x.com"}'), null)$$, 'Já existe uma ficha com este e-mail');
select t.recusa('e-mail malformado', $$select estagiario_salvar('n1', t.es('{"email":"abc"}'), null)$$, 'E-mail');
select t.recusa('situação inventada', $$select estagiario_salvar('n1', t.es('{"status":"Chefe"}'), null)$$, 'Situação');
select t.recusa('data inexistente', $$select estagiario_salvar('n1', t.es('{"inicio":"2026-02-30"}'), null)$$, 'Início');
select t.recusa('término antes do início', $$select estagiario_salvar('n1', t.es('{"inicio":"2026-05-01","fim":"2026-04-01"}'), null)$$, 'término precisa');
select t.recusa('mais de 30 horas por semana', $$select estagiario_salvar('n1', t.es('{"semanal":31}'), null)$$, '30 horas');
select t.recusa('semanal maior que a total', $$select estagiario_salvar('n1', t.es('{"semanal":30,"meta":20}'), null)$$, 'maior que a total');
select t.recusa('faculdade inexistente', $$select estagiario_salvar('n1', t.es('{"faculdade":"nada"}'), null)$$, 'Instituição');
select t.recusa('ficha sem faculdade', $$select estagiario_salvar('n1', t.es('{"faculdade":""}'), null)$$, 'Instituição');
select t.recusa('dia fora da lista', $$select estagiario_salvar('n1', t.es('{"dias":["Domingo"]}'), null)$$, 'Dias');
select t.recusa('campo com tipo errado', $$select estagiario_salvar('n1', t.es('{"telefone":{"a":1}}'), null)$$, 'Telefone');
select t.ok('grava, e campo desconhecido fica de fora', not (estagiario_salvar('n1', t.es('{"invasor":1,"meta":120,"semanal":6,"dias":["Segunda"]}'), null)->'dados') ? 'invasor');
select t.recusa('tela desatualizada não sobrescreve', $$select estagiario_salvar('n1', t.es(), '2020-01-01')$$, 'mudou depois');
select t.fora($f$insert into t.cadastro values ('estagiarios','w1', t.es('{"email":"w1@x.com","status":"Aguardando autorização"}')), ('estagiarios','w2', t.es('{"email":"w2@x.com","status":"Aguardando autorização"}'))$f$) \g /dev/null
select t.ok('autoriza quem espera', estagiario_autorizar('w1')->'dados'->>'status' = 'Ativo');
select t.recusa('não recusa quem já foi autorizado', $$select estagiario_recusar('w1')$$, 'não está mais esperando');
select estagiario_recusar('w2') \g /dev/null
select t.ok('recusa quem espera', t.dado('estagiarios','w2') is null);

\echo --- Saída do estagiário
select t.fora($f$insert into t.cadastro values
  ('estagiarios','s1', t.es('{"email":"s1@x.com"}')), ('estagiarios','s2', t.es('{"email":"s2@x.com"}')), ('pacientes','sp', t.pa()),
  ('atendimentos','sj1', t.at('{"paciente":"sp","estagiario":"s1","data":"2041-01-10"}')), ('atendimentos','sj2', t.at('{"paciente":"sp","estagiario":"s1","data":"2041-01-11"}')),
  ('atendimentos','ss', t.at('{"paciente":"sp","estagiario":"s1","data":"2041-01-12","participa":false}')), ('atendimentos','sc', t.at('{"paciente":"sp","estagiario":"s1","data":"2041-01-13","situacao":"Cancelado"}')),
  ('atendimentos','so', t.at('{"paciente":"sp","estagiario":"s2","data":"2041-01-14"}')),
  ('supervisoes','sv', t.su('{"estagiario":"s1","data":"2041-02-10"}')), ('reunioes','sr', t.re('{"data":"2041-04-01","presentes":["s1","s2"]}'))$f$) \g /dev/null
select t.ok('mostra o que muda, sem mudar nada', (select jsonb_agg(concat(i->>'id', ' ', i->>'efeito') order by i->>'id') from jsonb_array_elements(estagiario_saida('s1')->'itens') i) = '["sj1 fica","sj2 fica","sr sai","ss cancela","sv cancela"]'
  and t.dado('atendimentos','ss')->>'situacao' = 'Agendado');
select t.recusa('excluir sem confirmar', $$select cadastro_excluir('estagiarios', 's1', t.versao('estagiarios','s1'))$$, 'compromissos pela frente');
select t.recusa('encerrar sem confirmar', $$select estagiario_encerrar('s1', t.versao('estagiarios','s1'), 'Concluído', '2026-06-01')$$, 'compromissos pela frente');
select t.recusa('pela ficha não se encerra', $$select estagiario_salvar('s1', t.es('{"email":"s1@x.com","status":"Afastado"}'), t.versao('estagiarios','s1'))$$, 'use "Encerrar estágio"');
select t.recusa('nem se volta a esperar autorização', $$select estagiario_salvar('s1', t.es('{"email":"s1@x.com","status":"Aguardando autorização"}'), t.versao('estagiarios','s1'))$$, 'use "Encerrar estágio"');
select t.ok('e a ficha continua ativa', t.dado('estagiarios','s1')->>'status' = 'Ativo');
select estagiario_saida('s1')->>'marca' as marca \gset
select t.fora($f$update registros set dados = dados || '{"hora":"11:00"}', atualizado_em = clock_timestamp() where id = 'sj2'$f$) \g /dev/null
select t.recusa('confirmação antiga não vale se a agenda mudou', format($$select cadastro_excluir('estagiarios', 's1', t.versao('estagiarios','s1'), %L)$$, :'marca'), 'agenda deste estagiário mudou');
select t.ok('exclui com a confirmação', cadastro_excluir('estagiarios', 's1', t.versao('estagiarios','s1'), estagiario_saida('s1')->>'marca', '{sj2,so}') = '{"ficam":1,"cancelados":2,"supervisoes":1,"reunioes":1}' and t.dado('estagiarios','s1') is null);
select t.ok('em conjunto fica só com o psicólogo', t.dado('atendimentos','sj1') @> '{"estagiario":"","participa":true,"situacao":"Agendado"}');
select t.ok('em conjunto que o administrador escolheu é cancelado', t.dado('atendimentos','sj2')->>'situacao' = 'Cancelado');
select t.ok('sem o psicólogo é cancelado', t.dado('atendimentos','ss')->>'situacao' = 'Cancelado');
select t.ok('supervisão cancelada e reunião sem ele', t.dado('supervisoes','sv')->>'situacao' = 'Cancelada' and t.dado('reunioes','sr')->'presentes' = '["s2"]');
select t.ok('a agenda de outro estagiário não muda', t.dado('atendimentos','so') @> '{"estagiario":"s2","situacao":"Agendado"}');
select t.fora($f$insert into t.cadastro values ('atendimentos','socupa', t.at('{"paciente":"sp","estagiario":"","data":"2041-01-12"}'))$f$) \g /dev/null
select t.ok('desfazer devolve tudo o que ainda cabe', exclusao_desfazer('estagiarios', 's1') = '{"atendimentos":4,"sem_horario":1}' and t.dado('atendimentos','sj1')->>'estagiario' = 's1' and t.dado('supervisoes','sv')->>'situacao' = 'Confirmada' and t.dado('reunioes','sr')->'presentes' ? 's1');
select t.fora($f$insert into t.cadastro values ('atendimentos','spassado', t.at('{"paciente":"sp","estagiario":"s1","data":"2026-01-10"}')), ('supervisoes','svp', t.su('{"estagiario":"s1","data":"2026-02-10"}')),
  ('reunioes','srp', t.re('{"data":"2026-02-01","presentes":["s1"]}')), ('horas','sh', '{"estagiario":"s1","data":"2026-02-01","horas":2}')$f$),
  t.fora($f$insert into relatorios (estagiario, tipo, titulo, periodo) values ('s1','Relatório','Relatório','2026')$f$) \g /dev/null
select t.ok('com histórico, avisa antes', estagiario_saida('s1')->'historico' = '["1 atendimento","1 supervisão","1 reunião","1 registro de horas","1 relatório"]');
select t.recusa('e não exclui nem com a confirmação', $$select cadastro_excluir('estagiarios', 's1', t.versao('estagiarios','s1'), estagiario_saida('s1')->>'marca')$$, 'tem histórico .* não pode ser excluído');
select t.fora($f$update registros set dados = dados || '{"inicio":"2026-01-05","fim":"2026-12-01"}', atualizado_em = clock_timestamp() where colecao = 'estagiarios' and id = 's1'$f$) \g /dev/null
select t.recusa('término ' || n, format($$select estagiario_encerrar('s1', t.versao('estagiarios','s1'), 'Concluído', %L, estagiario_saida('s1')->>'marca')$$, d), a)
  from (values ('futuro', '2090-01-01', 'não pode ser futura'), ('antes do início', '2026-01-04', 'anterior ao início'), ('vazio', '', 'Confira a data'), ('inexistente', '2026-02-30', 'Confira a data')) x(n, d, a);
select t.recusa('situação que não é de saída', $$select estagiario_encerrar('s1', t.versao('estagiarios','s1'), 'Ativo', '2026-06-01', estagiario_saida('s1')->>'marca')$$, 'Escolha a situação');
select t.recusa('encerrar com a tela desatualizada', $$select estagiario_encerrar('s1', '2020-01-01', 'Concluído', '2026-06-01', estagiario_saida('s1')->>'marca')$$, 'mudou depois');
select t.ok('mas pode encerrar', estagiario_encerrar('s1', t.versao('estagiarios','s1'), 'Concluído', '2026-06-01', estagiario_saida('s1')->>'marca')->'saida' = '{"ficam":2,"cancelados":0,"supervisoes":1,"reunioes":1}');
select t.ok('grava o término real sem mexer no previsto', t.dado('estagiarios','s1') @> '{"status":"Concluído","encerrado":"2026-06-01","fim":"2026-12-01"}');
select t.recusa('encerrar duas vezes', $$select estagiario_encerrar('s1', t.versao('estagiarios','s1'), 'Afastado', '2026-06-01')$$, 'Só estágios ativos');
select t.ok('e o que já aconteceu continua com o nome dele', t.dado('atendimentos','spassado')->>'estagiario' = 's1' and t.dado('reunioes','srp')->'presentes' ? 's1' and estagiario_saida('s1')->'itens' = '[]');
select t.ok('corrige a situação e a data de quem já saiu', estagiario_salvar('s1', t.dado('estagiarios','s1') || '{"status":"Afastado","encerrado":"2026-05-01"}', t.versao('estagiarios','s1'))->'dados' @> '{"status":"Afastado","encerrado":"2026-05-01"}');
select t.recusa('mas não apaga a data', $$select estagiario_salvar('s1', t.dado('estagiarios','s1') || '{"encerrado":""}', t.versao('estagiarios','s1'))$$, 'Confira a data');
select t.recusa('pela ficha não se volta para Ativo', $$select estagiario_salvar('s1', t.dado('estagiarios','s1') || '{"status":"Ativo"}', t.versao('estagiarios','s1'))$$, 'use "Reabrir estágio"');
select t.ok('reabrir apaga o término real', estagiario_reabrir('s1', t.versao('estagiarios','s1'), estagiario_reabertura('s1')->>'marca')->'dados' @> '{"status":"Ativo","encerrado":"","fim":"2026-12-01"}');
select t.fora($f$insert into t.cadastro values ('estagiarios','w3', t.es('{"email":"w3@x.com","status":"Aguardando autorização"}')), ('horas','wh', '{"estagiario":"w3","horas":2}')$f$) \g /dev/null
select t.recusa('recusar cadastro com histórico', $$select estagiario_recusar('w3')$$, 'tem histórico');
select t.fora($f$delete from registros where id in ('w3','wh','sh')$f$) \g /dev/null

reset role;
delete from registros where colecao = 'estagiarios' and id = 's1';
select t.ok('pedido de exclusão da própria pessoa ainda pode ser feito no painel do banco', t.dado('estagiarios','s1') is null);
set role authenticated;

\echo --- Paciente
select t.recusa('sem início', $$select paciente_salvar('n1', t.pa('{"inicio":""}'), null)$$, 'Início do tratamento');
select t.ok('grava', paciente_salvar('n1', t.pa(), null) is not null);
select atendimento_salvar('a1', t.at('{"paciente":"n1","data":"2026-01-05"}'), null), atendimento_salvar('a2', t.at('{"paciente":"n1"}'), null), atendimento_salvar('a3', t.at('{"paciente":"n1","data":"2040-01-11"}'), null) \g /dev/null
select t.recusa('início depois de um atendimento', $$select paciente_salvar('n1', t.pa('{"inicio":"2026-02-01"}'), t.versao('pacientes','n1'))$$, 'O primeiro é de 05/01/2026');
select t.recusa('transferir para a mesma clínica', $$select paciente_transferir('n1', 'Canoas', '2026-01-10')$$, 'nova clínica');
select t.recusa('transferir com data futura', $$select paciente_transferir('n1', 'Cachoeirinha', '2100-01-10')$$, 'não pode ser futura');
select t.recusa('transferir para antes do início do tratamento', $$select paciente_transferir('n1', 'Cachoeirinha', '2001-01-01')$$, 'anterior ao início do tratamento');
select t.ok('transfere e anota', paciente_transferir('n1', 'Cachoeirinha', '2026-01-10')->'dados'->'transferencias' = '[{"de":"Canoas","para":"Cachoeirinha","data":"2026-01-10"}]');
select t.ok('editar não apaga nem inventa transferências', paciente_salvar('n1', t.pa('{"clinica":"Cachoeirinha","transferencias":[]}'), t.versao('pacientes','n1'))->'dados'->'transferencias' = '[{"de":"Canoas","para":"Cachoeirinha","data":"2026-01-10"}]');
select t.recusa('excluir com a tela desatualizada', $$select cadastro_excluir('pacientes', 'n1', '2020-01-01')$$, 'mudou depois');
select t.recusa('excluir coleção protegida', $$select cadastro_excluir('config', 'supervisao', now())$$, 'não pode ser excluído');
select t.ok('excluir cancela só o que vem pela frente', cadastro_excluir('pacientes', 'n1', t.versao('pacientes','n1')) = '{"cancelados":2}' and t.dado('atendimentos','a1')->>'situacao' = 'Realizado' and t.dado('atendimentos','a2')->>'situacao' = 'Cancelado');
select atendimento_salvar('ocupa', t.at('{"paciente":"p2","data":"2040-01-11"}'), null) \g /dev/null
select t.ok('desfazer devolve o que ainda cabe na agenda', exclusao_desfazer('pacientes', 'n1') = '{"atendimentos":1,"sem_horario":1}' and t.dado('atendimentos','a2')->>'situacao' = 'Agendado' and t.dado('atendimentos','a3')->>'situacao' = 'Cancelado');
select t.ok('e o paciente volta com as transferências', jsonb_array_length(t.dado('pacientes','n1')->'transferencias') = 1);
select t.recusa('desfazer duas vezes', $$select exclusao_desfazer('pacientes', 'n1')$$, 'mudou depois');

\echo --- Faculdade, reunião, estudo e horários de supervisão
select t.recusa('portal sem https', $$select faculdade_salvar('f1', '{"nome":"F","portal":"javascript:alert(1)"}', null)$$, 'Link do portal');
select t.recusa('faculdade sem dizer se aceita estudo', $$select faculdade_salvar('f1', '{"nome":"F"}', null)$$, 'Aceita estudo');
select t.ok('campos opcionais ficam vazios, não ausentes', faculdade_salvar('f1', '{"nome":"F","estudo":true}', null)->'dados' = privado_modelo.v || '{"nome":"F"}') from (select t.modelo('faculdades') v) privado_modelo;
select t.recusa('faculdade com estagiários não é excluída', $$select cadastro_excluir('faculdades', 'f0', t.versao('faculdades','f0'))$$, 'porque tem [0-9]+ estagiário');
select t.ok('faculdade sem estagiários pode ser excluída', cadastro_excluir('faculdades', 'f1', t.versao('faculdades','f1')) is not null and t.dado('faculdades','f1') is null);
select t.recusa('reunião com quem já concluiu', $$select reuniao_salvar('n1', t.re('{"presentes":["e3"]}'), null)$$, 'ativos desta clínica podem ser marcados como participantes');
select t.recusa('reunião com quem é de outra clínica', $$select reuniao_salvar('n1', t.re('{"presentes":["e4"]}'), null)$$, 'ativos desta clínica podem ser marcados como participantes');
select t.recusa('reunião sem pauta', $$select reuniao_salvar('n1', t.re('{"pauta":""}'), null)$$, 'Pauta');
select t.recusa('duração da reunião: ' || d, format('select reuniao_salvar(''n1'', t.re(''{"duracao":%s}''), null)', d), '[dD]uração') from unnest(array['0', '1.5', '1441', '"x"']) d;
select t.ok('grava a reunião', reuniao_salvar('n1', t.re(), null)->'dados' = t.re());
select t.fora($f$update registros set dados = dados || '{"status":"Concluído","encerrado":"2026-06-01"}' where colecao = 'estagiarios' and id = 'e1'$f$) \g /dev/null
select t.ok('presente que concluiu depois continua', reuniao_salvar('n1', t.re('{"pauta":"Outra"}'), t.versao('reunioes','n1')) is not null);
select t.fora($f$update registros set dados = dados || '{"status":"Ativo","encerrado":""}' where colecao = 'estagiarios' and id = 'e1'$f$) \g /dev/null
select t.recusa('arquivo que não foi enviado', $$select estudo_salvar('l1', t.li('{"arquivo":{"id":"nada","nome":"a.pdf","tipo":"application/pdf"}}'), null)$$, 'não chegou');
select t.recusa('tipo de arquivo proibido', $$select estudo_salvar('l1', t.li('{"arquivo":{"id":"arq1","nome":"a.html","tipo":"text/html"}}'), null)$$, 'Confira o arquivo');
select t.ok('material com arquivo', estudo_salvar('l1', t.li('{"arquivo":{"id":"arq1","nome":"a.pdf","tipo":"application/pdf"}}'), null)->'dados'->'arquivo'->>'id' = 'arq1');
select t.recusa('nenhum dia de supervisão', $$select supervisao_regra_salvar('{"dias":[],"inicio":"08:00","fim":"18:00","duracao":50}', t.versao('config', 'supervisao'))$$, 'pelo menos um dia');
select t.recusa('período que não cabe', $$select supervisao_regra_salvar('{"dias":["Segunda"],"inicio":"08:00","fim":"08:30","duracao":50}', t.versao('config', 'supervisao'))$$, 'caber');
select supervisao_regra_salvar('{"dias":["Segunda"],"inicio":"08:00","fim":"12:00","duracao":50}', t.versao('config', 'supervisao')) \g /dev/null
select t.ok('salva os horários de supervisão', t.dado('config','supervisao')->>'fim' = '12:00');

\echo --- Histórico
select estudo_salvar('l1', t.li('{"titulo":"Mudou"}'), t.versao('estudos','l1')) \g /dev/null
select t.fora($f$delete from storage.objects where name = 'arq1'$f$) \g /dev/null
select t.ok('recupera a versão anterior e avisa que o arquivo se foi', historico_recuperar(t.hist('estudos','l1','alterou')) = '{"sem_arquivo":true}' and t.dado('estudos','l1')->>'titulo' = 'Livro');
select cadastro_excluir('atendimentos', 'a2', t.versao('atendimentos','a2')) \g /dev/null
select atendimento_salvar('ocupa2', t.at('{"paciente":"p2"}'), null) \g /dev/null
select t.recusa('recuperar em horário ocupado', $$select historico_recuperar(t.hist('atendimentos','a2','excluiu'))$$, 'Conflito de horário');
select cadastro_excluir('atendimentos', 'ocupa2', t.versao('atendimentos','ocupa2')) \g /dev/null
select cadastro_excluir('pacientes', 'p2', t.versao('pacientes','p2')) \g /dev/null
select t.recusa('atendimento não volta sem o paciente', $$select historico_recuperar(t.hist('atendimentos','ocupa2','excluiu'))$$, 'recupere antes o paciente');
select t.recusa('nem por desfazer', $$select exclusao_desfazer('atendimentos','ocupa2')$$, 'recupere antes o paciente');
select exclusao_desfazer('pacientes', 'p2') \g /dev/null
select t.ok('com o paciente de volta, volta', historico_recuperar(t.hist('atendimentos','ocupa2','excluiu')) is not null and t.dado('atendimentos','ocupa2')->>'situacao' = 'Agendado');
select t.recusa('histórico inexistente', $$select historico_recuperar(-1)$$, 'não pode ser recuperado');

\echo --- Cópia de segurança
select jsonb_agg(t.cp(colecao, id, dados)) as copia from registros \gset
select t.ok('a cópia do próprio sistema restaura inteira', (copia_restaurar(:'copia')->>'total')::int = jsonb_array_length(:'copia'));
select t.recusa('cópia de formato antigo', $$select copia_restaurar(jsonb_build_array(t.cp('pacientes','c1', t.dado('pacientes','p1') - 'transferencias')))$$, 'outra versão do sistema');
select t.recusa('cópia com valor que não vale mais', $$select copia_restaurar(jsonb_build_array(t.cp('estagiarios','e1', (t.dado('estagiarios','e1') - array(select jsonb_object_keys(t.modelo('pessoas')))) || '{"semanal":44}')))$$, '30 horas');
select t.recusa('coleção desconhecida', $$select copia_restaurar(jsonb_build_array(t.cp('invasor','x','{}')))$$, 'não reconhece');
select t.recusa('um erro impede tudo', $$select copia_restaurar(jsonb_build_array(t.cp('pacientes','c1',t.modelo('pacientes')||t.pa()), t.cp('pacientes','c2',t.modelo('pacientes')||t.pa('{"nome":"Ruim","inicio":"ontem"}'))))$$, 'Problema em "Ruim", de pacientes');
select t.ok('e nada fica pela metade', t.dado('pacientes','c1') is null);
select t.recusa('e-mail que já está em outra ficha', $$select copia_restaurar(jsonb_build_array(t.cp('pessoas','c1',t.modelo('pessoas')||'{"nome":"Nova","email":"e1@x.com"}')))$$, 'e-mail de "Nova"');
select t.recusa('estágio de quem não está na cópia nem no sistema', $$select copia_restaurar(jsonb_build_array(t.cp('estagiarios','c1',t.modelo('estagiarios')||'{"pessoa":"sumiu","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f0"}')))$$, '"Pessoa"');
select t.ok('pessoa e estágio voltam em qualquer ordem', copia_restaurar(jsonb_build_array(t.cp('estagiarios','c3',t.modelo('estagiarios')||'{"pessoa":"c3","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f0"}'), t.cp('pessoas','c3',t.modelo('pessoas')||'{"nome":"Cópia"}')))->>'total' = '2' and t.dado('estagiarios','c3')->>'nome' = 'Cópia');
select t.ok('choque volta contado', copia_restaurar(jsonb_build_array(t.cp('atendimentos','c1',t.modelo('atendimentos')||t.at()))) = '{"total":1,"choques":1}');
select t.ok('atendimento de paciente já excluído também volta', copia_restaurar(jsonb_build_array(t.cp('atendimentos','c2',t.modelo('atendimentos')||t.at('{"paciente":"sumiu","data":"2026-01-02"}')))) is not null);
select t.ok('o histórico registra quem gravou', not exists (select 1 from historico where quem = 'adm@x.com' and quando is null) and (select quem from historico where registro = 'c2' limit 1) = 'adm@x.com');
