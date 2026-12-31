-- Avisos por e-mail: o que entra na fila, para quem vai e o que não deve sair.
\ir preparo.sql
update privado.ajustes set ligado = false where chave = 'avisos_email'; -- o preparo liga todas as chaves
-- Pega a fila como o script e resume em "texto>para". "t.sai" também dá baixa.
create function t.fila() returns text language sql security definer as $$ select coalesce(string_agg(x->>'texto' || '>' || split_part(x->>'para', '@', 1), ' ' order by x->>'texto', x->>'para'), '') from jsonb_array_elements(public.avisos_pegar()) x $$;
create function t.sai() returns text language plpgsql security definer as $$ declare v jsonb := public.avisos_pegar(); begin
  perform public.avisos_enviados(array(select jsonb_array_elements_text(x->'ids')::bigint from jsonb_array_elements(v) x));
  return coalesce((select string_agg(x->>'texto' || '>' || split_part(x->>'para', '@', 1) || coalesce(' ' || (x->>'data') || ' ' || (x->>'hora'), ''), ', ' order by x->>'texto', x->>'para', x->>'data') from jsonb_array_elements(v) x), ''); end $$;
create function t.linhas() returns integer language sql security definer as $$ select count(*)::integer from privado.avisos $$;
create function t.igual(nome text, veio text, certo text) returns text language plpgsql as $$ begin if veio is distinct from certo then raise exception 'FALHOU: % (veio "%")', nome, veio; end if; return 'ok  ' || nome; end $$;
grant execute on all functions in schema t to authenticated;
insert into aceites (email, estagiario, versao, confirmou_envio, aceitou_politica) values ('e4@x.com','e4',1,true,true);

select t.como('adm@x.com') \g /dev/null
set role authenticated;
select atendimento_salvar('a0', t.at('{"hora":"07:00"}'), null) \g /dev/null
select t.ok('desligado, nada entra na fila', t.linhas() = 0);
select t.fora($$update privado.ajustes set ligado = true where chave = 'avisos_email'$$) \g /dev/null

\echo --- Atendimento
select atendimento_salvar('a1', t.at(), null), atendimento_salvar('a2', t.at('{"hora":"12:00"}'), null) \g /dev/null
select t.fora($f$do $x$ begin if (select count(*) <> 2 or bool_or(to_jsonb(a)::text ~ 'p1|P1|@') from privado.avisos a) then raise exception 'FALHOU: a fila guarda dado que não devia'; end if; end $x$$f$) \g /dev/null
select t.igual('dois marcados viram um e-mail', t.sai(), 'atendimento>e1');
select atendimento_salvar('a1', t.dado('atendimentos','a1') || '{"obs":"x","duracao":40}', t.versao('atendimentos','a1')) \g /dev/null
select t.igual('observação e duração não avisam', t.sai(), '');
select atendimento_salvar('a1', t.dado('atendimentos','a1') || '{"hora":"15:00"}', t.versao('atendimentos','a1')) \g /dev/null
select t.igual('remarcado avisa', t.sai(), 'atendimento>e1');
select atendimento_situacao('a1', 'Cancelado', t.versao('atendimentos', 'a1')) \g /dev/null
select atendimento_situacao('a1', 'Agendado', t.versao('atendimentos', 'a1')) \g /dev/null
select t.igual('cancelado e desfeito antes do envio não avisa', t.sai(), '');
select atendimento_salvar('a1', t.dado('atendimentos','a1') || '{"estagiario":"e2"}', t.versao('atendimentos','a1')) \g /dev/null
select t.igual('trocar o estagiário avisa os dois', t.sai(), 'atendimento>e1, atendimento>e2');
select cadastro_excluir('atendimentos', 'a1', t.versao('atendimentos','a1')) \g /dev/null
select t.igual('excluído avisa', t.sai(), 'atendimento>e2');
select atendimento_salvar('a3', t.at('{"data":"2026-02-03"}'), null) \g /dev/null
select t.igual('o que já passou não avisa', t.sai(), '');
select cadastro_excluir('pacientes', 'p1', t.versao('pacientes','p1')) \g /dev/null
select t.igual('excluir o paciente avisa do cancelamento', t.sai(), 'atendimento>e1');

\echo --- Supervisão
select supervisao_salvar('s1', t.su(), null) \g /dev/null
select t.igual('marcada pelo psicólogo', t.sai(), 'supervisao_confirmada_aluno>e1 2040-02-10 10:00');
select supervisao_salvar('s1', t.dado('supervisoes','s1') || '{"resposta":"traga o caderno"}', t.versao('supervisoes','s1')) \g /dev/null
select t.igual('mudar só o recado não avisa', t.sai(), '');
select supervisao_salvar('s1', t.dado('supervisoes','s1') || '{"hora":"11:00"}', t.versao('supervisoes','s1')) \g /dev/null
select t.igual('remarcada confirma o horário novo', t.sai(), 'supervisao_confirmada_aluno>e1 2040-02-10 11:00');
select supervisao_salvar('s1', t.dado('supervisoes','s1') || '{"situacao":"Cancelada"}', t.versao('supervisoes','s1')) \g /dev/null
select t.igual('cancelada pelo psicólogo', t.sai(), 'supervisao_cancelada_aluno>e1 2040-02-10 11:00');
select supervisao_salvar('s2', t.su('{"hora":"14:00"}'), null) \g /dev/null
select t.sai() \g /dev/null
select cadastro_excluir('supervisoes', 's2', t.versao('supervisoes','s2')) \g /dev/null
select t.igual('excluída por erro de registro não avisa', t.sai(), '');
select exclusao_desfazer('supervisoes', 's2') \g /dev/null
select t.sai() \g /dev/null
select cadastro_excluir('supervisoes', 's2', t.versao('supervisoes','s2')) \g /dev/null
select exclusao_desfazer('supervisoes', 's2') \g /dev/null
select t.igual('excluída e desfeita logo não avisa', t.sai(), '');
select t.como('e1@x.com') \g /dev/null
select supervisao_cancelar('s2', t.versao('supervisoes', 's2')) \g /dev/null
select t.igual('cancelada pelo estagiário avisa só o psicólogo', t.sai(), 'supervisao_cancelada>adm 2040-02-10 14:00');
select t.fora($$insert into t.cadastro values ('supervisoes','s3', t.su('{"hora":"16:00","situacao":"Pedida"}')), ('supervisoes','s4', t.su('{"hora":"17:00","situacao":"Pedida"}')), ('supervisoes','s5', t.su('{"hora":"18:00","situacao":"Pedida"}'))$$) \g /dev/null
select t.igual('o pedido em si não avisa', t.sai(), '');
select supervisao_cancelar('s5', t.versao('supervisoes', 's5')) \g /dev/null
select t.igual('desistir de um pedido sem resposta não avisa', t.sai(), '');
select t.como('adm@x.com') \g /dev/null
select supervisao_responder('s3', 'Confirmada', '', t.versao('supervisoes', 's3')), supervisao_responder('s4', 'Recusada', 'não posso', t.versao('supervisoes', 's4')) \g /dev/null
select t.como('e1@x.com') \g /dev/null
select supervisao_cancelar('s3', t.versao('supervisoes', 's3')) \g /dev/null
select t.igual('recusada avisa; confirmada que o próprio estagiário já cancelou, não', t.sai(), 'supervisao_cancelada>adm 2040-02-10 16:00, supervisao_recusada_aluno>e1 2040-02-10 17:00');

\echo --- Relatório, cadastro e saída
select t.fora($$insert into relatorios (id, estagiario, tipo, titulo, periodo, situacao) values ('00000000-0000-0000-0000-000000000001','e1','Relatório','Teste','x','Enviado')$$) \g /dev/null
select t.como('adm@x.com') \g /dev/null
select relatorio_avaliar('00000000-0000-0000-0000-000000000001', null, 'Devolvido', null, 'corrija', t.avaliado('00000000-0000-0000-0000-000000000001')) \g /dev/null
select t.igual('relatório devolvido', t.sai(), 'relatorio>e1');
select relatorio_avaliar('00000000-0000-0000-0000-000000000001', null, 'Aprovado', 9, '', t.avaliado('00000000-0000-0000-0000-000000000001')) \g /dev/null
select t.igual('aprovado não avisa', t.sai(), '');
select t.como('e2@x.com') \g /dev/null
select exclusao_pedir() \g /dev/null
select exclusao_desistir() \g /dev/null
select t.igual('pedir a saída e desistir logo não avisa', t.sai(), '');
select exclusao_pedir() \g /dev/null
select t.igual('pedido de saída avisa o psicólogo', t.sai(), 'saida>adm');
select t.como('adm@x.com') \g /dev/null
create temp table cv as select convite_criar(null)->>'token' as aberto, convite_criar('com@x.com')->>'token' as direto;
create function pg_temp.entra(tok text) returns jsonb language sql as $$ select convite_concluir(tok, (select '{"nome":"Novo Aluno","nascimento":"2000-01-02","telefone":"51988880001","cep":"","cidade":"Canoas","endereco":"Rua A","numero":"1","complemento":"Casa","bairro":"Centro","urgNome":"Mãe","urgPar":"Mãe","urgTel":"51988880002","faculdade":"f0","semestre":"9º","modalidade":"EAD","clinica":"Canoas","tipo":"Estágio básico","inicio":"2027-01-04","fim":"2027-06-30","meta":120,"semanal":6,"dias":["Terça"],"supDia":"Sexta","supHora":"14:00","supDia2":"","supHora2":"","supForma":"Presencial","docs":["Seguro"],"docsOutros":"","pendencias":"","info":""}'::jsonb), 1, true, true, '2026-12-25') $$;
select t.como('com@x.com') \g /dev/null
select t.igual('convite com e-mail entra direto', pg_temp.entra((select direto from cv))->>'status', 'Ativo');
select t.igual('e não avisa', t.sai(), '');
select t.como('sem@x.com') \g /dev/null
select t.igual('convite sem e-mail espera', pg_temp.entra((select aberto from cv))->>'status', 'Aguardando autorização');
select t.igual('e avisa o psicólogo', t.sai(), 'cadastro>adm');

\echo --- Saída do estagiário e cópia de segurança
select t.como('adm@x.com') \g /dev/null
select supervisao_salvar('s6', t.su('{"estagiario":"e4","clinica":"Cachoeirinha","data":"2040-04-10"}'), null) \g /dev/null
select t.sai() \g /dev/null
select estagiario_encerrar('e4', t.versao('estagiarios','e4'), 'Concluído', to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'), estagiario_saida('e4')->>'marca') \g /dev/null
select t.igual('de quem saiu, só o aviso do encerramento', t.sai(), 'encerrado>e4');
select copia_restaurar(jsonb_build_array(jsonb_build_object('colecao', 'supervisoes', 'id', 'c1', 'dados', t.su('{"data":"2040-05-10"}')))) \g /dev/null
select t.ok('restaurar a cópia não enche a fila', t.linhas() = 0 and t.dado('supervisoes','c1') is not null);

\echo --- Entrega
select supervisao_salvar('s7', t.su('{"data":"2040-06-10"}'), null) \g /dev/null
select t.igual('entrega', t.fila(), 'supervisao_confirmada_aluno>e1');
select t.igual('não entrega de novo na hora', t.fila(), '');
select supervisao_salvar('s7', t.dado('supervisoes','s7') || '{"hora":"15:00"}', t.versao('supervisoes','s7')) \g /dev/null
select t.igual('mudança depois da entrega vira outro aviso', t.fila(), 'supervisao_confirmada_aluno>e1');
select t.fora($$update privado.avisos set proxima = now()$$) \g /dev/null
select t.igual('sem confirmação, volta uma vez só, com o horário atual', t.sai(), 'supervisao_confirmada_aluno>e1 2040-06-10 15:00');
select t.ok('confirmado, sai da fila', t.linhas() = 0);
select supervisao_salvar('s7', t.dado('supervisoes','s7') || '{"hora":"16:00"}', t.versao('supervisoes','s7')) \g /dev/null
select t.fora($$update privado.avisos set criado_em = now() - interval '25 hours'$$) \g /dev/null
select t.igual('depois de 24 horas, desiste e avisa da falha', t.sai(), 'falha>adm');
select t.ok('e nada fica na fila', t.linhas() = 0);

\echo --- Falhas do sistema
reset role;
create function t.falhas() returns text language sql security definer as $$ select coalesce(string_agg(quem || ' ' || acao || ' ' || registro || ' ' || (depois->>'nome'), ', ' order by id), '') from public.historico where colecao = 'falhas' $$;
create function t.atrasa(horas integer) returns void language sql security definer as $$ update public.historico set quando = quando - horas * interval '1 hour' where colecao = 'falhas' $$;
grant execute on function t.falhas(), t.atrasa(integer) to authenticated;
set role authenticated;
select t.igual('a falha fica no histórico', t.falhas(), 'Sistema falhou email E-mail');
select t.fora($$select public.falha_registrar('drive'), public.falha_registrar('drive')$$) \g /dev/null
select t.igual('na mesma hora, uma vez só', t.falhas(), 'Sistema falhou email E-mail, Sistema falhou drive Google Drive');
select t.igual('e um e-mail', t.sai(), 'falha>adm');
select t.atrasa(2) \g /dev/null
select t.fora($$select public.falha_registrar('drive')$$) \g /dev/null
select t.ok('mais tarde, outra linha, sem outro e-mail', t.falhas() like '%drive%drive%' and t.sai() = '');
select t.atrasa(30) \g /dev/null
select t.fora($$select public.falha_registrar('drive'), public.falha_registrar('servidor')$$) \g /dev/null
select t.igual('depois de um dia sem falha, avisa de novo, e duas juntas são um e-mail', t.sai(), 'falha>adm');
select t.atrasa(30) \g /dev/null
select t.fora($$select public.falha_registrar('drive'); update privado.avisos set criado_em = now() - interval '25 hours'$$) \g /dev/null
select t.ok('o aviso de falha que não sai não gera outro', t.sai() = '' and t.linhas() = 0);
select t.atrasa(30) \g /dev/null
select t.fora($$update privado.ajustes set ligado = false where chave = 'avisos_email'; select public.falha_registrar('drive'); update privado.ajustes set ligado = true where chave = 'avisos_email'$$) \g /dev/null
select t.ok('com os e-mails desligados, só o histórico', t.linhas() = 0 and t.falhas() like '%drive Google Drive');
select t.recusa('o site não registra falha', $$select falha_registrar('drive')$$, 'permission denied');

\echo --- Falha e permissão
select t.fora($$alter table privado.avisos add constraint quebra check (false) not valid$$) \g /dev/null
set client_min_messages = error;
select supervisao_salvar('s8', t.su('{"data":"2040-07-10"}'), null) \g /dev/null
select t.ok('com a fila quebrada, o cadastro é salvo', t.dado('supervisoes','s8') is not null and t.linhas() = 0);
select t.recusa('o site não lê a fila', 'select avisos_pegar()', 'permission denied');
select t.recusa('nem dá baixa', $$select avisos_enviados('{1}')$$, 'permission denied');
select t.recusa('nem vê a tabela', 'select * from privado.avisos', 'permission denied');
