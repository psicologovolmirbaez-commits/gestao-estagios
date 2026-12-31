-- Apagar os dados pessoais de quem saiu e apagar de vez um cadastro já excluído.
\ir preparo.sql
create function t.resto(palavra text) returns bigint language sql security definer as $$ select (select count(*) from public.historico h where h::text ~ palavra) + (select count(*) from public.registros r where r::text ~ palavra) $$;
create function t.cp(c text, i text, d jsonb) returns jsonb language sql as $$ select jsonb_build_object('colecao', c, 'id', i, 'dados', d) $$;
create function t.bruto(c text, i text) returns jsonb language sql security definer as $$ select dados from public.registros where colecao = c and id = i $$;
grant execute on all functions in schema t to authenticated;
select t.fora($f$update registros set dados = dados || '{"telefone":"51999990000","cidade":"SEGREDO","urgNome":"SEGREDO","nascimento":"2000-01-02"}' where colecao = 'pessoas' and id in ('e1','e3')$f$) \g /dev/null
select t.fora($f$update registros set dados = dados || '{"obs":"SEGREDO","supDia":"Segunda","docsOutros":"Fica"}' where colecao = 'estagiarios' and id = 'e3'$f$) \g /dev/null
insert into t.cadastro values ('horas','h1','{"estagiario":"e3","data":"2026-05-01","horas":4,"atividade":"Observação da rotina"}');

select t.como('e1@x.com') \g /dev/null
set role authenticated;
select t.recusa('estagiário não apaga', $$select estagiario_apagar_dados('e1', now())$$, 'administrador');
select t.recusa('nem de vez', $$select estagiario_apagar_de_vez('e1')$$, 'administrador');
select t.recusa('nem lê o que foi apagado', $$select * from privado.apagados$$, 'permission denied');
select t.como('adm@x.com') \g /dev/null

\echo --- Dados pessoais de quem saiu
select t.recusa('estágio em aberto', $$select estagiario_apagar_dados('e1', t.versao('estagiarios','e1'))$$, 'estágio em aberto');
select t.recusa('tela desatualizada', $$select estagiario_apagar_dados('e3', '2020-01-01')$$, 'mudou depois');
select t.bruto('pessoas','e3') as pessoa, t.bruto('estagiarios','e3') as estagio, clock_timestamp() as antes \gset
select t.resto('SEGREDO') as com \gset
select t.ok('devolve a ficha sem os dados', estagiario_apagar_dados('e3', t.versao('estagiarios','e3'))->'dados' @> '{"nome":"Três","email":"e3@x.com","telefone":"","cidade":"","urgNome":"","nascimento":"","obs":"","supDia":"","docsOutros":"Fica","status":"Concluído","encerrado":"2026-07-10"}');
select t.ok('as horas ficam', t.bruto('horas','h1')->>'horas' = '4');
select t.ok('nada resta no histórico dela', not exists (select 1 from historico where registro = 'e3' and historico::text ~ 'SEGREDO|51999990000|2000-01-02'));
select t.ok('o do outro estagiário fica', t.resto('SEGREDO') > 0 and t.resto('SEGREDO') < :com and t.dado('estagiarios','e1')->>'cidade' = 'SEGREDO');
select t.ok('fica anotado quem apagou', (select quem = 'adm@x.com' and acao = 'apagou' and antes is null from historico where registro = 'e3' order by id desc limit 1));
select t.recusa('não se recupera', format('select historico_recuperar(%s)', (select max(id) from historico where registro = 'e3' and acao = 'apagou')), 'não pode ser recuperado');

\echo --- Cópia de segurança
select t.ok('a cópia antiga volta sem o que foi apagado', copia_restaurar(jsonb_build_array(t.cp('pessoas','e3',:'pessoa'), t.cp('estagiarios','e3',:'estagio')), :'antes')->>'total' = '2' and t.dado('estagiarios','e3') @> '{"nome":"Três","telefone":"","cidade":"","obs":"","supDia":"","docsOutros":"Fica"}');
select t.ok('sem data, conta como antiga', copia_restaurar(jsonb_build_array(t.cp('pessoas','e3',:'pessoa'))) is not null and t.dado('estagiarios','e3')->>'cidade' = '');
select t.ok('e nada volta pelo histórico', not exists (select 1 from historico where registro = 'e3' and historico::text ~ 'SEGREDO'));
select estagiario_salvar('e3', t.dado('estagiarios','e3') || '{"telefone":"51988887777"}', t.versao('estagiarios','e3')) \g /dev/null
select t.ok('telefone informado depois é mantido', copia_restaurar(jsonb_build_array(t.cp('pessoas','e3',:'pessoa')), :'antes') is not null and t.dado('estagiarios','e3')->>'telefone' = '51988887777');
select t.ok('cópia feita depois volta inteira', copia_restaurar(jsonb_build_array(t.cp('pessoas','e3',:'pessoa'::jsonb || '{"cidade":"Nova"}')), clock_timestamp()) is not null and t.dado('estagiarios','e3')->>'cidade' = 'Nova');

\echo --- Apagar de vez
select t.recusa('quem ainda está cadastrado', $$select estagiario_apagar_de_vez('e2')$$, 'ainda está cadastrado');
select t.recusa('quem nunca existiu', $$select estagiario_apagar_de_vez('nada')$$, 'não está mais no histórico');
select supervisao_salvar('s1', t.su('{"estagiario":"e2","obs":"SEGREDO2"}'), null) \g /dev/null
select t.fora($f$update registros set dados = dados || '{"cidade":"SEGREDO2"}' where colecao = 'pessoas' and id = 'e2'$f$) \g /dev/null
select t.fora($f$insert into convites (resumo, email, concluido_em, estagiario) values ('x', 'e2@x.com', now(), 'e2')$f$) \g /dev/null
select t.bruto('pessoas','e2') as pessoa, t.bruto('estagiarios','e2') as estagio, clock_timestamp() as antes \gset
select cadastro_excluir('estagiarios', 'e2', t.versao('estagiarios','e2'), estagiario_saida('e2')->>'marca') \g /dev/null
select t.ok('excluído, continua no histórico', t.resto('SEGREDO2') > 0 and t.resto('e2@x.com') > 0);
select estagiario_apagar_de_vez('e2') \g /dev/null
select t.ok('não resta nada', t.resto('SEGREDO2') = 0 and t.resto('e2@x.com') = 0 and not exists (select 1 from aceites where estagiario = 'e2') and not exists (select 1 from convites where estagiario = 'e2') and t.bruto('supervisoes','s1') is null);
select t.ok('fica só a anotação', (select count(*) = 1 and min(acao) = 'apagou' and min(depois::text) = '{}' from historico where registro = 'e2'));
select t.recusa('não se desfaz', $$select exclusao_desfazer('estagiarios','e2')$$, 'Não há exclusão');
select t.recusa('nem se apaga duas vezes', $$select estagiario_apagar_de_vez('e2')$$, 'não está mais no histórico');
select t.ok('a cópia antiga não o traz de volta', copia_restaurar(jsonb_build_array(t.cp('pessoas','e2',:'pessoa'), t.cp('estagiarios','e2',:'estagio'), t.cp('faculdades','f0',t.bruto('faculdades','f0'))), :'antes')->>'total' = '1' and t.bruto('pessoas','e2') is null);
select t.ok('os outros não mudaram', t.dado('estagiarios','e1')->>'cidade' = 'SEGREDO' and exists (select 1 from aceites where estagiario = 'e1'));

\echo --- Quem voltou com outro cadastro
select cadastro_excluir('estagiarios', 'e4', t.versao('estagiarios','e4')) \g /dev/null
select t.fora($f$insert into t.cadastro values ('estagiarios','e5','{"nome":"Quatro","email":"e4@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f0"}')$f$) \g /dev/null
select t.fora($f$insert into aceites (email, estagiario, versao, confirmou_envio, aceitou_politica) values ('e4@x.com','e5',1,true,true)$f$) \g /dev/null
select estagiario_apagar_de_vez('e4') \g /dev/null
select t.ok('o cadastro novo e o aceite dele ficam', t.dado('estagiarios','e5')->>'email' = 'e4@x.com' and exists (select 1 from aceites where estagiario = 'e5') and not exists (select 1 from historico where registro = 'e4' and acao <> 'apagou'));

\echo --- Pedido do estagiário
select t.como('e1@x.com') \g /dev/null
select exclusao_pedir() as um \gset
select t.ok('pede, e pedir de novo não muda a data', exclusao_pedir() = :'um');
select t.ok('e o pedido aparece em Meus dados', (meus_dados()->>'pediuExclusao')::timestamptz = :'um');
select t.ok('não lê os pedidos', (select count(*) = 0 from pedidos_exclusao));
select t.recusa('nem grava direto', $$insert into pedidos_exclusao values ('e2')$$, 'permission denied');
select t.ok('nada mudou na ficha', t.dado('estagiarios','e1') @> '{"status":"Ativo","cidade":"SEGREDO"}');
select exclusao_desistir() \g /dev/null
select t.ok('desiste', meus_dados()->>'pediuExclusao' is null);
select exclusao_pedir() \g /dev/null
select t.como('sem@x.com') \g /dev/null
select t.recusa('quem não é estagiário não pede', $$select exclusao_pedir()$$, 'sem acesso');
select t.como('adm@x.com') \g /dev/null
select t.ok('o administrador vê o pedido', (select count(*) = 1 from pedidos_exclusao where estagiario = 'e1'));
select t.recusa('data errada não encerra nem apaga', $$select estagiario_encerrar('e1', t.versao('estagiarios','e1'), 'Afastado', '2099-01-01', estagiario_saida('e1')->>'marca', '{}', true)$$, 'futura');
select t.ok('nada saiu', t.dado('estagiarios','e1')->>'cidade' = 'SEGREDO' and exists (select 1 from pedidos_exclusao));
select t.ok('encerra e apaga juntos', estagiario_encerrar('e1', t.versao('estagiarios','e1'), 'Afastado', '2026-12-01', estagiario_saida('e1')->>'marca', '{}', true)->'dados' @> '{"status":"Afastado","encerrado":"2026-12-01","cidade":"","nome":"Um"}');
select t.ok('o pedido foi atendido e nada resta', not exists (select 1 from pedidos_exclusao) and not exists (select 1 from historico where registro = 'e1' and historico::text ~ 'SEGREDO'));
select t.ok('ainda dá para reabrir', estagiario_reabrir('e1', t.versao('estagiarios','e1'), estagiario_reabertura('e1')->>'marca', '{}')->'dados'->>'status' = 'Ativo');
select t.como('e1@x.com') \g /dev/null
select exclusao_pedir() \g /dev/null
select meus_dados_salvar(meus_dados() || '{"telefone":"51988887777","cidade":"Canoas","endereco":"R","numero":"1","complemento":"C","bairro":"B","urgNome":"U","urgPar":"Outro","urgTel":"5134701234"}', (meus_dados()->>'versao')::timestamptz) \g /dev/null
select t.como('adm@x.com') \g /dev/null
select t.ok('sem marcar, encerra e mantém os dados', estagiario_encerrar('e1', t.versao('estagiarios','e1'), 'Afastado', '2026-12-01', estagiario_saida('e1')->>'marca')->'dados' @> '{"status":"Afastado","cidade":"Canoas"}');
select t.ok('e o pedido sai', not exists (select 1 from pedidos_exclusao));

\echo --- Dados do paciente, depois de cinco anos
-- Este teste roda com a data de verdade: a última falta do paciente v3 fica sempre a um mês de completar os cinco anos.
select to_char(d, 'YYYY-MM-DD') as falta, to_char(d + interval '5 years', 'DD/MM/YYYY') as guarda from (select (now() at time zone 'America/Sao_Paulo')::date - interval '59 months' as d) x \gset
select t.fora(replace($f$insert into t.cadastro values
  ('pacientes','v1','{"nome":"VELHO","clinica":"Canoas","status":"Alta","inicio":"2020-01-06","psicologo":"Volmir Baez","obs":"VELHO"}'),
  ('pacientes','v2','{"nome":"VELHO2","clinica":"Canoas","status":"Em tratamento","inicio":"2020-01-06","psicologo":"Volmir Baez"}'),
  ('pacientes','v3','{"nome":"Recente","clinica":"Canoas","status":"Alta","inicio":"2020-01-06","psicologo":"Volmir Baez"}'),
  ('atendimentos','va','{"clinica":"Canoas","paciente":"v1","estagiario":"e3","data":"2021-06-01","hora":"10:00","duracao":50,"psicologo":"Volmir Baez","participa":true,"situacao":"Realizado","obs":"VELHO","serie":""}'),
  ('atendimentos','vx','{"clinica":"Canoas","paciente":"v1","estagiario":"e3","data":"2021-06-08","hora":"10:00","duracao":50,"psicologo":"Volmir Baez","participa":true,"situacao":"Cancelado","obs":"VELHO","serie":""}'),
  ('atendimentos','vb','{"clinica":"Canoas","paciente":"v3","estagiario":"e3","data":"FALTA","hora":"10:00","duracao":50,"psicologo":"Volmir Baez","participa":true,"situacao":"Faltou","obs":"FICA","serie":""}')$f$, 'FALTA', :'falta')) \g /dev/null
select t.fora($f$update registros set dados = dados || '{"obs":"VELHO mudou"}' where id in ('v1','va')$f$) \g /dev/null
select cadastro_excluir('atendimentos', 'vx', t.versao('atendimentos','vx')) \g /dev/null
select t.como('e4@x.com') \g /dev/null
select t.recusa('estagiário não apaga paciente', $$select paciente_apagar('v1', now())$$, 'administrador');
select t.como('adm@x.com') \g /dev/null
select t.recusa('em tratamento', $$select paciente_apagar('v2', t.versao('pacientes','v2'))$$, 'em tratamento');
select t.recusa('antes do prazo, contado da última falta', $$select paciente_apagar('v3', t.versao('pacientes','v3'))$$, 'guardados até ' || :'guarda');
select t.recusa('tela desatualizada', $$select paciente_apagar('v1', '2020-01-01')$$, 'mudou depois');
select t.recusa('quem nunca existiu', $$select paciente_apagar('nada', null)$$, 'não está mais no sistema');
select t.bruto('pacientes','v1') as pac, t.bruto('atendimentos','va') as ate, clock_timestamp() as antes \gset
select paciente_apagar('v1', t.versao('pacientes','v1')) \g /dev/null
select t.ok('não resta nome nem observação', t.resto('VELHO( |")') = 0 and t.bruto('pacientes','v1') is null);
select t.ok('o atendimento continua contando', t.bruto('atendimentos','va') @> '{"obs":"","data":"2021-06-01","duracao":50,"estagiario":"e3","situacao":"Realizado"}');
select t.ok('os outros pacientes ficam', t.bruto('pacientes','v2')->>'nome' = 'VELHO2' and t.bruto('atendimentos','vb')->>'obs' = 'FICA');
select t.ok('fica só a anotação de quem apagou', (select count(*) = 1 and min(acao) = 'apagou' and min(quem) = 'adm@x.com' and min(depois::text) = '{}' from historico where registro = 'v1'));
select t.recusa('não se desfaz', $$select exclusao_desfazer('pacientes','v1')$$, 'Não há exclusão');
select t.recusa('nem se apaga duas vezes', $$select paciente_apagar('v1', null)$$, 'não está mais no sistema');
select t.ok('a cópia antiga não o traz de volta', copia_restaurar(jsonb_build_array(t.cp('pacientes','v1',:'pac'), t.cp('atendimentos','va',:'ate')), :'antes')->>'total' = '1' and t.resto('VELHO( |")') = 0);
select t.fora($f$update registros set dados = dados || '{"status":"Alta"}' where id = 'v2'$f$) \g /dev/null
select cadastro_excluir('pacientes', 'v2', t.versao('pacientes','v2')) \g /dev/null
select cadastro_excluir('pacientes', 'v3', t.versao('pacientes','v3')) \g /dev/null
select t.recusa('o prazo vale também para o excluído', $$select paciente_apagar('v3', null)$$, 'guardados até');
select paciente_apagar('v2', null) \g /dev/null
select t.ok('sem atendimento, conta do início; o já excluído sai do histórico', t.resto('VELHO2') = 0);
