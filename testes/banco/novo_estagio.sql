-- Mais de um estágio da mesma pessoa e "Meus dados".
\ir preparo.sql
create function t.fi(o jsonb default '{}') returns jsonb language sql as $$ select '{"nome":"Três da Silva","nascimento":"2000-01-02","telefone":"51988880001","cep":"","cidade":"Canoas","endereco":"Rua A","numero":"1","complemento":"Casa","bairro":"Centro",
  "urgNome":"Mãe","urgPar":"Mãe","urgTel":"51988880002","faculdade":"f1","semestre":"9º","modalidade":"EAD","clinica":"Canoas","tipo":"Estágio básico","inicio":"2027-01-04","fim":"2027-06-30","meta":120,"semanal":6,
  "dias":["Terça"],"supDia":"Sexta","supHora":"14:00","supDia2":"","supHora2":"","supForma":"Presencial","docs":["Seguro"],"docsOutros":"","pendencias":"","info":""}'::jsonb || o $$;
create function t.concluir(o jsonb default '{}') returns void language sql as $$ select novo_estagio_concluir(t.fi(o), 1, true, true, '2026-12-25') $$;
create function t.gente(e text) returns bigint language sql security definer as $$ select count(*) from public.registros where colecao = 'pessoas' and dados->>'email' = e $$;
create function t.aceites(e text) returns text language sql security definer as $$ select string_agg(estagiario, ',' order by id) from public.aceites where email = e $$;
create function t.entra(e text) returns boolean language sql security definer as $$ select privado.antes_de_criar_usuario(jsonb_build_object('user', jsonb_build_object('email', e, 'app_metadata', '{"provider":"google"}'::jsonb))) = '{}' $$;
create function t.convites(e text) returns text language sql security definer as $$ select string_agg(coalesce(estagiario, 'aberto'), ',') from public.convites where email = e and cancelado_em is null $$;
grant execute on all functions in schema t to authenticated, anon;
insert into t.cadastro values ('faculdades','f1','{"nome":"F1"}'),
  ('horas','h1','{"estagiario":"e3","data":"2026-05-01","horas":80,"atividade":"Observação da rotina"}'),
  ('atendimentos','a1','{"estagiario":"e3","paciente":"p1","clinica":"Canoas","data":"2026-05-04","hora":"10:00","duracao":50,"psicologo":"Volmir Baez","participa":true,"situacao":"Realizado"}');
update registros set dados = dados || '{"faculdade":"f0","semestre":"5º","modalidade":"Presencial","obs":"anotação do Volmir","inicio":"2026-03-02","encerrado":"2026-07-10"}' where colecao = 'estagiarios' and id = 'e3';
update registros set dados = dados || '{"telefone":"51966660001"}' where colecao = 'pessoas' and id = 'e3';
insert into aceites (email, estagiario, versao, confirmou_envio, aceitou_politica) values ('e3@x.com','e3',1,true,true);
insert into relatorios (estagiario, tipo, titulo, periodo, situacao) values ('e3','Semanal','Antigo','maio','Aprovado');

select t.como('e3@x.com') \g /dev/null
set role authenticated;
\echo --- Quem já saiu, sem prazo aberto, não entra
select t.ok('encerrado não entra', meu_papel() is null);
select t.recusa('nem conclui um estágio que não foi aberto', $$select t.concluir()$$, 'sem acesso');
select t.recusa('nem abre um estágio', $$select estagiario_novo_estagio('e3','x','Estágio básico','Canoas')$$, 'administrador');

select t.como('adm@x.com') \g /dev/null
\echo --- O Volmir abre
select t.recusa('estágio ainda ativo', $$select estagiario_novo_estagio('e1','x','Estágio básico','Canoas')$$, 'Encerre o estágio atual');
select t.recusa('tipo inválido', $$select estagiario_novo_estagio('e3','x','Outro','Canoas')$$, 'Tipo de estágio');
select t.recusa('sem clínica', $$select estagiario_novo_estagio('e3','x','Estágio básico','')$$, 'Clínica');
select t.recusa('segunda ficha solta com o mesmo e-mail', $$select estagiario_salvar('x', '{"nome":"X","email":" E3@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f0"}', null)$$, 'e-mail');
select t.recusa('nem encerrada, por fora', $$select t.fora('insert into t.cadastro values (''estagiarios'',''x'',''{"email":"E3@x.com","status":"Concluído"}'')')$$, 'registros_email_unico');
select t.recusa('situação de espera só pelo serviço', $$select estagiario_salvar('e3', t.dado('estagiarios','e3') || '{"status":"Aguardando o aluno"}', t.versao('estagiarios','e3'))$$, 'use "Novo estágio"');
select t.recusa('convite para um administrador', $$select convite_criar(' Adm@x.com ')$$, 'é de um administrador');
select t.recusa('convite para quem já fez estágio', $$select convite_criar('e3@x.com')$$, 'use "Novo estágio"');
select t.recusa('convite para quem tem estágio aberto', $$select convite_criar('e1@x.com')$$, 'Já existe uma ficha');
select estagiario_novo_estagio('e3','e3b','Estágio específico','Cachoeirinha') \g /dev/null
-- Sem convite pendente, a ficha à espera do aluno já basta para criar o login dele, e só o dele.
select t.ok('novo estágio: entra pelo e-mail da ficha', t.entra('E3@x.com') and not t.entra('ninguem@x.com'));
select t.ok('ficha nova com os dados da pessoa e sem os do estágio', t.dado('estagiarios','e3b') @> '{"nome":"Três","faculdade":"f0","semestre":"5º","tipo":"Estágio específico","clinica":"Cachoeirinha","status":"Aguardando o aluno","pessoa":"e3","obs":"","inicio":"","encerrado":""}');
select t.ok('a anterior não muda', t.dado('estagiarios','e3') @> '{"status":"Concluído","tipo":"Estágio básico","encerrado":"2026-07-10","obs":"anotação do Volmir"}');
select t.ok('o convite vai para o e-mail da ficha', convite_criar('e3@x.com')->>'email' = 'e3@x.com');
select t.recusa('dois abertos', $$select estagiario_novo_estagio('e3','e3c','Estágio básico','Canoas')$$, 'outro estágio em aberto');
select t.recusa('reabrir o antigo', $$select estagiario_reabrir('e3', t.versao('estagiarios','e3'))$$, 'outro estágio em aberto');
select t.recusa('marcar atendimento antes de o aluno concluir', $$select atendimento_salvar('n1', t.at('{"clinica":"Cachoeirinha","paciente":"p4","estagiario":"e3b"}'), null)$$, 'ativos');

select t.como('e3@x.com') \g /dev/null
\echo --- O aluno confere e conclui
select t.ok('cai na tela do novo estágio', meu_papel() = 'novo_estagio');
select t.ok('sem ver nada do sistema até concluir', (select count(*) from registros) = 0 and (select count(*) from relatorios) = 0);
select t.recusa('nem as horas', $$select minhas_horas()$$, 'sem acesso');
select t.recusa('nem "Meus dados"', $$select meus_dados()$$, 'sem acesso');
select t.ok('formulário já preenchido', novo_estagio_ver()->'ficha' @> '{"nome":"Três","semestre":"5º","tipo":"Estágio específico"}' and jsonb_array_length(novo_estagio_ver()->'faculdades') = 2);
select t.ok('sem as observações do Volmir', novo_estagio_ver()::text !~ 'obs|anotação');
select t.recusa('sem aceitar a política', $$select novo_estagio_concluir(t.fi(), 1, true, false, '2026-12-25')$$, 'confirmações');
select t.recusa('política de outra versão', $$select novo_estagio_concluir(t.fi(), 9, true, true, '2026-12-25')$$, 'política foi atualizada');
select t.recusa('telefone errado', $$select t.concluir('{"telefone":"123"}')$$, 'seu telefone');
select t.recusa('término antes do início', $$select t.concluir('{"fim":"2026-01-01"}')$$, 'término');
select t.recusa('mais de 30 horas por semana', $$select t.concluir('{"semanal":31}')$$, '30 horas');
select t.recusa('mais de 6 horas por dia', $$select t.concluir('{"semanal":6.5}')$$, '6 h 30 min por dia');
select t.concluir('{"email":"outro@x.com","status":"Concluído","obs":"invadi","pessoa":"e1","encerrado":"2020-01-01"}') \g /dev/null
select t.ok('tipo e clínica continuam os do Volmir', t.dado('estagiarios','e3b') @> '{"tipo":"Estágio específico","clinica":"Cachoeirinha"}');
select t.ok('e-mail, situação, observações e pessoa não vêm do aluno', t.dado('estagiarios','e3b') @> '{"email":"e3@x.com","status":"Ativo","obs":"","pessoa":"e3","encerrado":""}');
select t.ok('o resto é o que ele preencheu', t.dado('estagiarios','e3b') @> '{"nome":"Três da Silva","faculdade":"f1","semestre":"9º","meta":120,"inicio":"2027-01-04"}');
select t.ok('nome e contato mudam também na ficha antiga', t.dado('estagiarios','e3') @> '{"nome":"Três da Silva","telefone":"51988880001"}');
select t.ok('faculdade e semestre da antiga ficam', t.dado('estagiarios','e3') @> '{"faculdade":"f0","semestre":"5º","status":"Concluído"}');
select t.ok('entra direto', meu_papel() = 'estagiario');
select t.ok('o convite fica como usado', t.convites('e3@x.com') = 'e3b');
select t.ok('cada estágio tem o seu aceite', t.aceites('e3@x.com') = 'e3,e3b');
select t.recusa('não conclui duas vezes', $$select t.concluir()$$, 'sem acesso');
select t.ok('horas do zero, com a meta nova', minhas_horas()->>'meta' = '120' and minhas_horas()->'registros' = '[]' and (minhas_horas()->>'atendimentos')::numeric = 0);
select t.ok('agenda e relatórios antigos não aparecem', minha_semana('2026-05-04')->'atendimentos' = '[]' and (select count(*) from relatorios) = 0);

\echo --- Meus dados
select t.ok('vê só o que é seu', meus_dados() @> '{"nome":"Três da Silva","faculdade":"F1","tipo":"Estágio específico"}' and not meus_dados() ?| array['obs','pessoa','status']);
select meus_dados_salvar(t.fi('{"telefone":"51977770001","nome":"Outro nome","email":"x@x.com","tipo":"Estágio básico","semestre":"1º","meta":1,"status":"Concluído","obs":"oi"}'), (meus_dados()->>'versao')::timestamptz) \g /dev/null
select t.ok('muda o contato', t.dado('estagiarios','e3b')->>'telefone' = '51977770001');
select t.ok('e mais nada', t.dado('estagiarios','e3b') @> '{"nome":"Três da Silva","email":"e3@x.com","tipo":"Estágio específico","semestre":"9º","meta":120,"status":"Ativo","obs":""}');
select t.ok('o contato vale para todas as fichas da pessoa', t.dado('estagiarios','e3')->>'telefone' = '51977770001');
select t.recusa('contato incompleto', $$select meus_dados_salvar(t.fi('{"urgNome":" "}'), (meus_dados()->>'versao')::timestamptz)$$, 'obrigatórios');
select t.recusa('parentesco fora da lista', $$select meus_dados_salvar(t.fi('{"urgPar":"Vizinho"}'), (meus_dados()->>'versao')::timestamptz)$$, 'obrigatórios');
select t.ok('traz a preferência de supervisão', meus_dados() @> '{"supDia":"Sexta","supHora":"14:00","supDia2":"","supForma":"Presencial"}');
select minha_preferencia_salvar('{"supDia":"Segunda","supHora":"16:00","supDia2":"Sexta","supHora2":"10:00","supForma":"Indiferente","obs":"oi","meta":1}') \g /dev/null
select t.ok('muda a preferência e mais nada', t.dado('estagiarios','e3b') @> '{"supDia":"Segunda","supHora":"16:00","supDia2":"Sexta","supHora2":"10:00","supForma":"Indiferente","obs":"","meta":120}');
select t.recusa('dia sem horário', $$select minha_preferencia_salvar('{"supDia":"Segunda"}')$$, 'dias e horários da supervisão');
select t.recusa('horário sem dia', $$select minha_preferencia_salvar('{"supHora":"10:00"}')$$, 'dias e horários da supervisão');
select t.recusa('só o segundo dia', $$select minha_preferencia_salvar('{"supDia2":"Sexta","supHora2":"10:00"}')$$, 'dias e horários da supervisão');
select t.recusa('os dois no mesmo dia', $$select minha_preferencia_salvar('{"supDia":"Sexta","supHora":"08:00","supDia2":"Sexta","supHora2":"10:00"}')$$, 'dias e horários da supervisão');
select t.recusa('dia fora da lista', $$select minha_preferencia_salvar('{"supDia":"Domingo","supHora":"08:00"}')$$, 'dias e horários da supervisão');
select t.recusa('horário que não existe', $$select minha_preferencia_salvar('{"supDia":"Sexta","supHora":"25:00"}')$$, 'dias e horários da supervisão');
select t.recusa('forma fora da lista', $$select minha_preferencia_salvar('{"supForma":"Carta"}')$$, 'dias e horários da supervisão');
select t.recusa('pedido sem dados', $$select minha_preferencia_salvar(null)$$, 'Confira os dados');
select minha_preferencia_salvar('{}') \g /dev/null
select t.ok('pode ficar em branco', t.dado('estagiarios','e3b') @> '{"supDia":"","supHora":"","supDia2":"","supHora2":"","supForma":""}');
select t.recusa('sem gravação direta na tabela', $$update registros set dados = '{}' where id = 'e3b'$$, 'permission denied');
select t.como('e1@x.com') \g /dev/null
select t.ok('outro estagiário só vê os dele', meus_dados()->>'email' = 'e1@x.com');
select t.como('adm@x.com') \g /dev/null
select t.recusa('nem grava preferência', $$select minha_preferencia_salvar('{}')$$, 'sem acesso');
select t.recusa('administrador não usa "Meus dados"', $$select meus_dados()$$, 'sem acesso');
select t.ok('o histórico diz quem mudou', (select quem from historico where colecao = 'pessoas' and registro = 'e3' and depois->>'telefone' = '51977770001') = 'e3@x.com');
select t.ok('uma mudança de contato, uma linha no histórico', (select count(*) from historico where depois->>'telefone' = '51977770001' and antes->>'telefone' <> '51977770001') = 1);

\echo --- Datas e horas: o aluno informa, o Volmir confere
select t.ok('começa sem conferência', t.dado('estagiarios','e3b')->>'conferido' = '' and t.dado('estagiarios','e3b')->>'mudou' <> '');
select t.recusa('o Volmir não usa a tela do aluno', $$select meu_tempo_salvar(t.fi())$$, 'sem acesso');
select t.como('e3@x.com') \g /dev/null
select t.recusa('o aluno não confere a si mesmo', $$select estagiario_conferir('e3b', null, t.versao('estagiarios','e3b'))$$, 'administrador');
select t.recusa('nem as próprias horas', $$select horas_conferir('e3b', '{"h1":"2020-01-01"}', true)$$, 'administrador');
select meu_tempo_salvar(t.fi('{"meta":130,"tipo":"Estágio básico","status":"Concluído","conferido":"2026-01-01"}')) \g /dev/null
select t.ok('antes da conferência, a mudança já vale', t.dado('estagiarios','e3b') @> '{"meta":130,"novoInicio":"","conferido":"","tipo":"Estágio específico","status":"Ativo"}');
select t.recusa('data que não existe', $$select meu_tempo_salvar(t.fi('{"fim":"2027-02-30"}'))$$, 'datas');
select t.recusa('término antes do início', $$select meu_tempo_salvar(t.fi('{"fim":"2026-02-01"}'))$$, 'término');
select t.recusa('semanal acima da total', $$select meu_tempo_salvar(t.fi('{"meta":5}'))$$, 'maior que a total');
select t.recusa('sem carga horária', $$select meu_tempo_salvar(t.fi('{"meta":""}'))$$, 'horas');
select t.recusa('dia fora da lista', $$select meu_tempo_salvar(t.fi('{"dias":["Domingo"]}'))$$, 'dias');
select t.versao('estagiarios','e3b') as antiga \gset
select meu_tempo_salvar(t.fi()) \g /dev/null
select t.como('adm@x.com') \g /dev/null
select t.recusa('o Volmir não confere o que não viu', format('select estagiario_conferir(''e3b'', null, %L)', :'antiga'), 'mudou depois');
select estagiario_conferir('e3b', null, t.versao('estagiarios','e3b')) \g /dev/null
select t.ok('conferido', t.dado('estagiarios','e3b') @> '{"meta":120}' and t.dado('estagiarios','e3b')->>'conferido' <> '');
select t.como('e3@x.com') \g /dev/null
select t.ok('o aluno recebe o pedido de volta', meu_tempo_salvar(t.fi('{"meta":80,"fim":"2027-07-30","dias":["Quinta"]}')) @> '{"meta":120,"novoMeta":80,"novoFim":"2027-07-30"}');
select t.ok('depois da conferência, valem os números conferidos', t.dado('estagiarios','e3b') @> '{"meta":120,"fim":"2027-06-30","dias":["Terça"],"novoDias":["Quinta"]}' and minhas_horas()->>'meta' = '120');
select t.ok('o acesso não muda', meu_papel() = 'estagiario');
select meu_tempo_salvar(t.fi()) \g /dev/null
select t.ok('voltar ao conferido desfaz o pedido', t.dado('estagiarios','e3b') @> '{"meta":120,"novoInicio":"","novoMeta":"","novoDias":[]}');
select meu_tempo_salvar(t.fi('{"meta":80}')) \g /dev/null
select t.como('adm@x.com') \g /dev/null
select estagiario_salvar('e3b', t.dado('estagiarios','e3b') || '{"obs":"nota","novoMeta":1,"conferido":"2020-01-01"}', t.versao('estagiarios','e3b')) \g /dev/null
select t.ok('editar outro campo não mexe na conferência', t.dado('estagiarios','e3b') @> '{"meta":120,"novoMeta":80,"obs":"nota"}' and t.dado('estagiarios','e3b')->>'conferido' > '2020-01-01');
select estagiario_conferir('e3b', null, t.versao('estagiarios','e3b')) \g /dev/null
select t.ok('aceitar passa a valer', t.dado('estagiarios','e3b') @> '{"meta":80,"novoInicio":"","novoMeta":""}');
select t.como('e3@x.com') \g /dev/null
select meu_tempo_salvar(t.fi('{"meta":800}')) \g /dev/null
select t.como('adm@x.com') \g /dev/null
select t.recusa('correção com erro', $$select estagiario_conferir('e3b', t.fi('{"semanal":50}'), t.versao('estagiarios','e3b'))$$, '30 horas');
select estagiario_conferir('e3b', t.fi('{"meta":120,"tipo":"Estágio básico","email":"x@x.com"}'), t.versao('estagiarios','e3b')) \g /dev/null
select t.ok('corrigir já deixa conferido e só muda datas e horas', t.dado('estagiarios','e3b') @> '{"meta":120,"novoMeta":"","tipo":"Estágio específico","email":"e3@x.com"}');
select t.como('e3@x.com') \g /dev/null
select meu_tempo_salvar(t.fi('{"meta":90}')) \g /dev/null
select t.como('adm@x.com') \g /dev/null
select estagiario_salvar('e3b', t.dado('estagiarios','e3b') || '{"meta":100}', t.versao('estagiarios','e3b')) \g /dev/null
select t.ok('mudar as horas em "Editar" também confere', t.dado('estagiarios','e3b') @> '{"meta":100,"novoMeta":"","novoInicio":""}');
select t.recusa('estágio encerrado não se confere', $$select estagiario_conferir('e3', null, t.versao('estagiarios','e3'))$$, 'em andamento');
select t.recusa('ficha sem datas precisa da correção', $$select estagiario_conferir('e2', null, t.versao('estagiarios','e2'))$$, 'datas');

\echo --- Registros de horas
select t.como('e3@x.com') \g /dev/null
select t.recusa('horas antes do início do novo estágio', $$select horas_salvar(null, '2026-12-01', 120, 'Observação da rotina', '')$$, 'anterior ao início');
select t.fora($$update registros set dados = dados || '{"inicio":"2026-08-03"}' where id = 'e3b'$$) \g /dev/null
select horas_salvar(null, '2026-12-01', 120, 'Observação da rotina', '') \g /dev/null
select horas_salvar(null, '2026-12-02', 60, 'Observação da rotina', '') \g /dev/null
select r->>'id' as ha from jsonb_array_elements(minhas_horas()->'registros') r where r->>'data' = '2026-12-01' \gset
select r->>'id' as hb from jsonb_array_elements(minhas_horas()->'registros') r where r->>'data' = '2026-12-02' \gset
select t.versao('horas', :'hb') as vb \gset
select horas_salvar(:'hb', '2026-12-02', 90, 'Observação da rotina', '') \g /dev/null
select t.como('adm@x.com') \g /dev/null
select t.recusa('registro que mudou: nada é conferido', format('select horas_conferir(''e3b'', jsonb_build_object(%L, t.versao(''horas'', %L), %L, %L), true)', :'ha', :'ha', :'hb', :'vb'), 'mudaram');
select t.ok('nem o outro', coalesce(t.dado('horas', :'ha')->>'conferido', '') = '');
select t.recusa('registro de outra pessoa', format('select horas_conferir(''e1'', jsonb_build_object(%L, t.versao(''horas'', %L)), true)', :'ha', :'ha'), 'mudaram');
select t.recusa('sem registros', $$select horas_conferir('e3b', '{}', true)$$, 'Escolha');
select t.ok('confere os dois', horas_conferir('e3b', jsonb_build_object(:'ha', t.versao('horas', :'ha'), :'hb', t.versao('horas', :'hb')), true) = 2);
select t.como('e3@x.com') \g /dev/null
select t.recusa('conferido não muda', format('select horas_salvar(%L, ''2026-12-01'', 600, ''Observação da rotina'', '''')', :'ha'), 'já foi conferido');
select t.recusa('nem é excluído', format('select horas_excluir(%L)', :'ha'), 'já foi conferido');
select t.ok('o aluno vê o que foi conferido', (select count(*) from jsonb_array_elements(minhas_horas()->'registros') r where r->>'conferido' <> '') = 2);
select horas_salvar(null, '2026-12-03', 60, 'Observação da rotina', '') \g /dev/null
select t.ok('registro novo continua livre', jsonb_array_length(minhas_horas()->'registros') = 3);
select t.como('adm@x.com') \g /dev/null
select horas_conferir('e3b', jsonb_build_object(:'hb', t.versao('horas', :'hb')), false) \g /dev/null
select t.como('e3@x.com') \g /dev/null
select horas_excluir(:'hb') \g /dev/null
select t.ok('liberado, o aluno corrige ou exclui', t.dado('horas', :'hb') is null);
select t.como('adm@x.com') \g /dev/null

\echo --- O Volmir continua no controle
select t.versao('estagiarios','e3') as v3 \gset
select t.ok('a tela não troca a pessoa', estagiario_salvar('e3b', t.dado('estagiarios','e3b') || '{"pessoa":"e1","email":"novo@x.com"}', t.versao('estagiarios','e3b'))->'dados'->>'pessoa' = 'e3');
select t.ok('o e-mail muda na pessoa e vale nos dois estágios', t.gente('novo@x.com') = 1 and t.dado('estagiarios','e3')->>'email' = 'novo@x.com');
select t.recusa('estágio aberto antes da mudança de contato está desatualizado', format($$select estagiario_salvar('e3', t.dado('estagiarios','e3'), %L)$$, :'v3'), 'mudou depois');
select t.recusa('e-mail de outra pessoa', $$select estagiario_salvar('e3b', t.dado('estagiarios','e3b') || '{"email":"e1@x.com"}', t.versao('estagiarios','e3b'))$$, 'Já existe uma ficha');
select t.recusa('versão antiga da ficha antiga', $$select estagiario_salvar('e3', t.dado('estagiarios','e3'), '2020-01-01')$$, 'mudou depois');
select t.como('e3@x.com') \g /dev/null
select t.ok('o e-mail antigo perde o acesso', meu_papel() is null);
select t.como('novo@x.com') \g /dev/null
select t.ok('o novo precisa aceitar a política', meu_papel() = 'aceite');
select politica_aceitar(1, true, true) \g /dev/null
select t.ok('e entra', meu_papel() = 'estagiario');
select t.como('adm@x.com') \g /dev/null
select estagiario_encerrar('e3b', t.versao('estagiarios','e3b'), 'Concluído', (now() at time zone 'America/Sao_Paulo')::date::text) \g /dev/null
select estagiario_novo_estagio('e3b','e3c','Estágio básico','Canoas') \g /dev/null
select t.ok('terceiro estágio, com a mesma pessoa', t.dado('estagiarios','e3c')->>'pessoa' = 'e3');
select convite_criar('novo@x.com') \g /dev/null
select estagiario_salvar('e3c', t.dado('estagiarios','e3c') || '{"email":"novissimo@x.com"}', t.versao('estagiarios','e3c')) \g /dev/null
select t.ok('trocar o e-mail cancela o convite do endereço antigo', t.convites('novo@x.com') is null);
select cadastro_excluir('estagiarios','e3c', t.versao('estagiarios','e3c')) \g /dev/null
select t.ok('aberto por engano pode ser excluído', t.dado('estagiarios','e3c') is null);
select exclusao_desfazer('estagiarios','e3c') \g /dev/null
select t.ok('e volta ligado à pessoa', t.dado('estagiarios','e3c')->>'pessoa' = 'e3');
select t.recusa('nem por fora a pessoa tem dois estágios abertos', $$select t.fora('update registros set dados = dados || ''{"status":"Ativo","encerrado":""}'' where colecao = ''estagiarios'' and id = ''e3b''')$$, 'um_estagio_aberto');

\echo --- A pessoa sai com o último estágio
select estagiario_salvar('so1', '{"nome":"Só Um","email":"so1@x.com","telefone":"51966660009","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f1"}' || jsonb_build_object('dias', '[]'::jsonb), null)->'dados'->>'pessoa' as so \gset
select t.ok('ficha nova cria a pessoa e o estágio', t.dado('pessoas', :'so') @> '{"nome":"Só Um","telefone":"51966660009"}' and t.dado('estagiarios','so1')->>'nome' = 'Só Um');
select cadastro_excluir('estagiarios','so1', t.versao('estagiarios','so1')) \g /dev/null
select t.ok('excluir o único estágio exclui a pessoa', t.dado('pessoas', :'so') is null and t.gente('so1@x.com') = 0);
select t.recusa('a pessoa sozinha não volta', format('select historico_recuperar(t.hist(''pessoas'', %L, ''excluiu''))', :'so'), 'Recupere o estágio');
select exclusao_desfazer('estagiarios','so1') \g /dev/null
select t.ok('desfazer devolve os dois', t.dado('estagiarios','so1') @> '{"nome":"Só Um","email":"so1@x.com"}');
select cadastro_excluir('estagiarios','so1', t.versao('estagiarios','so1')) \g /dev/null
select historico_recuperar(t.hist('estagiarios','so1','excluiu')) \g /dev/null
select t.ok('recuperar pelo histórico também', t.dado('estagiarios','so1') @> '{"nome":"Só Um","telefone":"51966660009"}');
select cadastro_excluir('estagiarios','so1', t.versao('estagiarios','so1')) \g /dev/null
select jsonb_agg(t.cp) as copia from (select jsonb_build_object('colecao', colecao, 'id', id, 'dados', dados) as cp from registros where colecao in ('estagiarios','pessoas')) t \gset
select t.ok('a cópia restaura todas as fichas', (copia_restaurar(:'copia')->>'total')::int = 10 and t.dado('estagiarios','e3b')->>'pessoa' = 'e3');

\echo --- Convite continua igual
select convite_criar('zero@x.com')->>'token' as tk \gset
select convite_criar(null)->>'token' as tl \gset
select t.como('zero@x.com') \g /dev/null
select t.recusa('no convite o aluno não se libera para 40 horas', format('select convite_concluir(%L, t.fi(''{"semanal":40,"dias":[],"ampliada":true}''), 1, true, true, ''2026-12-25'')', :'tk'), '30 horas');
select t.ok('cadastro por convite', convite_concluir(:'tk', t.fi(), 1, true, true, '2026-12-25') = '{"status":"Ativo"}');
select t.ok('e o acesso é imediato', meu_papel() = 'estagiario');
select t.recusa('quem já tem ficha não usa outro convite', format('select convite_concluir(%L, t.fi(), 1, true, true, ''2026-12-25'')', :'tl'), 'já tem cadastro');
select t.como('sete@x.com') \g /dev/null
select t.recusa('convite com telefone errado', format('select convite_concluir(%L, t.fi(''{"telefone":"1"}''), 1, true, true, ''2026-12-25'')', :'tl'), 'seu telefone');
select t.ok('link sem e-mail espera autorização', convite_concluir(:'tl', t.fi(), 1, true, true, '2026-12-25') = '{"status":"Aguardando autorização"}');
select t.ok('e cai na tela de espera', meu_papel() = 'aguardando');

reset role;
\echo --- Preferência de supervisão no cadastro
select t.ok('no específico, pode ficar em branco', privado.ficha_do_aluno(t.fi('{"tipo":"Estágio específico","supDia":"","supHora":"","supForma":""}')) @> '{"supDia":"","supForma":""}');
select t.ok('no básico, não é guardada', privado.ficha_do_aluno(t.fi()) @> '{"tipo":"Estágio básico","supDia":"","supHora":"","supForma":""}');
select t.recusa('no específico, dia sem horário', $$select privado.ficha_do_aluno(t.fi('{"tipo":"Estágio específico","supHora":""}'))$$, 'dias e horários da supervisão');
update registros set dados = dados || '{"tipo":"Estágio básico"}' where colecao = 'estagiarios' and id = 'e1';
select t.como('e1@x.com') \g /dev/null
select t.recusa('no básico, também não se grava em "Meus dados"', $$select minha_preferencia_salvar('{}')$$, 'só para o estágio específico');
