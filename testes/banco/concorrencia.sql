-- Duas pessoas com a mesma tela aberta: quem salva depois, com a tela antiga, é avisado e nada muda.
\ir preparo.sql
create function t.dia(n integer) returns text language sql as $$ select ((now() at time zone 'America/Sao_Paulo')::date + n)::text $$; -- hoje mais n dias
create function t.contato(o jsonb default '{}') returns jsonb language sql as $$ select '{"telefone":"51988887777","cep":"","cidade":"Canoas","endereco":"R","numero":"1","complemento":"C","bairro":"B","urgNome":"U","urgPar":"Outro","urgTel":"5134701234"}'::jsonb || o $$;
create function t.rel() returns text language sql security definer as $$ select concat_ws('|', situacao, nota, comentario) from public.relatorios $$;
create function t.convite(e text) returns uuid language sql security definer as $$ select id from public.convites where email = e $$;
grant execute on all functions in schema t to authenticated, anon;
select t.como('adm@x.com') \g /dev/null
set role authenticated;

\echo --- Atendimento e supervisão remarcados
select atendimento_salvar('a1', t.at(), null) \g /dev/null
select t.versao('atendimentos','a1') as antiga \gset
select atendimento_salvar('a1', t.at('{"data":"2040-01-17"}'), :'antiga') \g /dev/null
select t.recusa('cancelar com a tela antiga', format('select atendimento_situacao(''a1'', ''Cancelado'', %L)', :'antiga'), 'mudou depois que você abriu');
select t.recusa('nem sem dizer a versão', $$select atendimento_situacao('a1', 'Cancelado', null)$$, 'mudou depois que você abriu');
select t.ok('o novo horário continua marcado', t.dado('atendimentos','a1') @> '{"data":"2040-01-17","situacao":"Agendado"}');
select t.ok('com a tela em dia, cancela', atendimento_situacao('a1', 'Cancelado', t.versao('atendimentos','a1'))->'dados'->>'situacao' = 'Cancelado');
select t.fora($$insert into t.cadastro values ('supervisoes','s1',t.su()), ('supervisoes','s2',t.su('{"data":"2040-02-13","situacao":"Pedida"}'))$$) \g /dev/null
select t.versao('supervisoes','s1') as s1, t.versao('supervisoes','s2') as s2 \gset
select supervisao_salvar('s1', t.su('{"data":"2040-02-17"}'), :'s1'), supervisao_salvar('s2', t.su('{"data":"2040-02-20","situacao":"Pedida"}'), :'s2') \g /dev/null
select t.recusa('confirmar pedido que mudou de data', format('select supervisao_responder(''s2'', ''Confirmada'', '''', %L)', :'s2'), 'mudou depois que você abriu');
select t.como('e1@x.com') \g /dev/null
select t.recusa('o aluno não cancela o horário que não viu', format('select supervisao_cancelar(''s1'', %L)', :'s1'), 'mudou depois que você abriu');
select t.ok('ela continua marcada', t.dado('supervisoes','s1')->>'situacao' = 'Confirmada');
select x->>'versao' as nova from jsonb_array_elements(minha_semana('2040-02-13')->'supervisoes') x where x->>'id' = 's1' \gset
select supervisao_cancelar('s1', :'nova') \g /dev/null
select t.ok('com a versão que a agenda dele mostra, cancela', t.dado('supervisoes','s1')->>'situacao' = 'Cancelada');

\echo --- "Meus dados"
select meus_dados()->>'versao' as minha \gset
select t.fora($$update registros set dados = dados || '{"telefone":"51911112222"}', atualizado_em = clock_timestamp() where colecao = 'pessoas' and id = 'e1'$$) \g /dev/null
select t.recusa('o aluno não grava por cima da correção', format('select meus_dados_salvar(t.contato(), %L)', :'minha'), 'mudaram depois que você abriu');
select t.ok('a correção continua', t.dado('pessoas','e1')->>'telefone' = '51911112222');
select meus_dados_salvar(t.contato(), (meus_dados()->>'versao')::timestamptz) as depois \gset
select t.ok('com os dados em dia, grava e devolve a versão nova', t.dado('pessoas','e1')->>'telefone' = '51988887777' and :'depois' = (meus_dados()->>'versao')::timestamptz);
select t.ok('salvar de novo sem recarregar a página', meus_dados_salvar(t.contato('{"numero":"2"}'), :'depois') is not null and t.dado('pessoas','e1')->>'numero' = '2');

\echo --- Horários de supervisão, relatório e convite
select t.como('adm@x.com') \g /dev/null
select supervisao_regra_salvar('{"dias":["Segunda"],"inicio":"08:00","fim":"12:00","duracao":50}', null) \g /dev/null
select t.recusa('horários salvos por outra pessoa', $$select supervisao_regra_salvar('{"dias":["Terça"],"inicio":"08:00","fim":"18:00","duracao":50}', null)$$, 'Os horários mudaram');
select t.ok('ficam os primeiros', t.dado('config','supervisao') @> '{"dias":["Segunda"],"fim":"12:00"}');
select t.ok('com a versão, salva', supervisao_regra_salvar('{"dias":["Terça"],"inicio":"08:00","fim":"18:00","duracao":50}', t.versao('config','supervisao')) is not null and t.dado('config','supervisao')->>'fim' = '18:00');
select t.fora($$insert into relatorios (id, estagiario, tipo, titulo, periodo, situacao) values ('00000000-0000-0000-0000-0000000000a1','e1','Relatório','Teste','x','Enviado')$$) \g /dev/null
select t.ok('ver o arquivo põe em avaliação', relatorio_avaliar('00000000-0000-0000-0000-0000000000a1', null, 'Em avaliação', null, null, null) = 'Em avaliação' and t.rel() = 'Em avaliação');
select relatorio_avaliar('00000000-0000-0000-0000-0000000000a1', null, 'Aprovado', 9, 'Bom', null) \g /dev/null
select t.ok('ver de novo não desfaz a avaliação, e diz como está', relatorio_avaliar('00000000-0000-0000-0000-0000000000a1', null, 'Em avaliação', null, null, null) = 'Aprovado' and t.rel() = 'Aprovado|9.00|Bom');
select t.recusa('devolver por cima de quem já aprovou', $$select relatorio_avaliar('00000000-0000-0000-0000-0000000000a1', null, 'Devolvido', null, 'Refaça', null)$$, 'foi avaliado depois que você abriu');
select t.ok('fica a primeira avaliação', t.rel() = 'Aprovado|9.00|Bom');
select t.ok('quem a viu pode mudar', relatorio_avaliar('00000000-0000-0000-0000-0000000000a1', null, 'Devolvido', null, 'Refaça', t.avaliado('00000000-0000-0000-0000-0000000000a1')) = 'Devolvido' and t.rel() = 'Devolvido|Refaça');
select convite_criar('novo@x.com') \g /dev/null
select t.fora($$update convites set concluido_em = now()$$) \g /dev/null
select t.recusa('cancelar convite que acabou de ser usado', $$select convite_cancelar(t.convite('novo@x.com'))$$, 'já foi usado e não pode mais ser cancelado');

\echo --- Reunião de hoje, ao encerrar o estágio
create temp table reu as select * from (values ('acabou', '00:00', '1', true), ('sem_duracao', '23:59', '""', false), ('vai_acabar', '00:00', '1440', false), ('sem_hora', '', '""', true)) x(id, hora, duracao, passou);
select t.fora(format($$insert into t.cadastro values ('reunioes', %L, '{"tipo":"Semanal","clinica":"Canoas","data":"%s","hora":"%s","duracao":%s,"pauta":"x","presentes":["e2"]}')$$, id, t.dia(0), hora, duracao)) from reu \g /dev/null
select t.ok('cada reunião de hoje: ' || id, passou = (not estagiario_saida('e2')->'itens' @> jsonb_build_array(jsonb_build_object('id', id)))) from reu;
select t.ok('as que passaram contam como histórico', estagiario_saida('e2')->'historico' ? '2 reuniões');
select estagiario_encerrar('e2', t.versao('estagiarios','e2'), 'Concluído', t.dia(0), estagiario_saida('e2')->>'marca') \g /dev/null
select t.ok('o nome fica só nas que passaram: ' || id, (t.dado('reunioes', id)->'presentes' ? 'e2') = passou) from reu;
select t.ok('ao reabrir, voltam as que ainda não terminaram', (select count(*) from jsonb_array_elements(estagiario_reabertura('e2')->'itens') x where x->>'colecao' = 'reunioes' and x->>'motivo' = '') = 2);
