-- Acesso do aluno depois do encerramento: três semanas, o que continua, o que fecha e os e-mails.
\ir preparo.sql
insert into aceites (email, estagiario, versao, confirmou_envio, aceitou_politica) values ('e4@x.com','e4',1,true,true);
create function t.sai() returns text language plpgsql security definer as $$ declare v jsonb := public.avisos_pegar(); begin
  perform public.avisos_enviados(array(select jsonb_array_elements_text(x->'ids')::bigint from jsonb_array_elements(v) x));
  return coalesce((select string_agg(x->>'texto' || '>' || split_part(x->>'para', '@', 1) || coalesce(' +' || ((x->>'data')::date - privado.hoje()::date), ''), ', ' order by x->>'texto', x->>'para') from jsonb_array_elements(v) x), ''); end $$;
create function t.igual(nome text, veio text, certo text) returns text language plpgsql as $$ begin if veio is distinct from certo then raise exception 'FALHOU: % (veio "%")', nome, veio; end if; return 'ok  ' || nome; end $$;
create function t.dia(n integer) returns date language sql security definer as $$ select privado.hoje()::date + n $$;
create function t.ate(i text) returns integer language sql security definer as $$ select ate - privado.hoje()::date from public.acessos where estagiario = i $$;
create function t.dorme(i text, n integer) returns void language sql security definer set app.sem_aviso = '1' as $$ update public.acessos set ate = privado.hoje()::date + n where estagiario = i $$; -- faz de conta que os dias passaram
grant execute on all functions in schema t to authenticated;
select t.fora($$update registros set dados = dados || '{"inicio":"2020-02-01","fim":"2041-01-01"}' where colecao = 'estagiarios' and id in ('e1','e4')$$) \g /dev/null
select t.fora($$insert into relatorios (id, estagiario, tipo, titulo, periodo, situacao) values ('00000000-0000-0000-0000-000000000001','e1','Relatório','Teste','x','Enviado')$$) \g /dev/null

select t.como('adm@x.com') \g /dev/null
set role authenticated;
select t.recusa('ativo não tem prazo', $$select acesso_salvar('e1', t.dia(5))$$, 'não está encerrado');
select atendimento_salvar('a1', t.at(), null), supervisao_salvar('s1', t.su(), null) \g /dev/null
select t.sai() \g /dev/null
select estagiario_encerrar('e1', t.versao('estagiarios','e1'), 'Concluído', t.dia(-60)::text, estagiario_saida('e1')->>'marca') \g /dev/null
select t.ok('três semanas contadas de hoje, não do término', t.ate('e1') = 21);
select t.igual('um e-mail só, sem o da agenda', t.sai(), 'encerrado>e1 +21');

\echo --- O que continua
select t.como('e1@x.com') \g /dev/null
select t.ok('continua entrando', meu_papel() = 'estagiario' and meu_acesso() = jsonb_build_object('ate', t.dia(21), 'encerrado', t.dia(-60), 'tipo', meus_dados()->>'tipo'));
select t.ok('lê os relatórios', (select count(*) = 1 from relatorios));
select t.ok('lê os materiais', privado.eh_estagiario());
select horas_salvar(null, t.dia(-60), 60, 'Estudo e relatórios', '') \g /dev/null
select t.ok('lança horas até o término', jsonb_array_length(minhas_horas()->'registros') = 1);
select t.recusa('mas não depois dele', $$select horas_salvar(null, t.dia(-59), 60, 'Estudo e relatórios', '')$$, 'O estágio terminou em');
select t.ok('envia relatório', relatorio_reservar(null, (case when meus_dados()->>'tipo' = 'Estágio básico' then 'Semanal' else 'Relatório' end), 'Final', 'x', true, 'pdf', 'application/pdf', 10) ? 'versao');

\echo --- O que fecha
select t.recusa('agenda', $$select minha_semana(t.dia(0))$$, 'Conta sem acesso');
select t.recusa('horários de supervisão', $$select supervisao_horarios(t.dia(1), false)$$, 'Conta sem acesso');
select t.recusa('pedido de supervisão', $$select supervisao_pedir(t.dia(3), '10:00', false, '')$$, 'Conta sem acesso');
select t.recusa('contato', $$select meus_dados_salvar('{}', null)$$, 'Conta sem acesso');
select t.recusa('datas e horas', $$select meu_tempo_salvar('{}')$$, 'Conta sem acesso');
select t.recusa('preferência', $$select minha_preferencia_salvar('{}')$$, 'Conta sem acesso');
select t.recusa('pedido de exclusão', $$select exclusao_pedir()$$, 'Conta sem acesso');
select t.recusa('não estende o próprio prazo', $$select acesso_salvar('e1', t.dia(90))$$, 'administrador');
select t.recusa('nem por fora', $$update acessos set ate = '2099-01-01'$$, 'permission denied');
select t.ok('nem lê a tabela', (select count(*) = 0 from acessos));
select t.como('e2@x.com') \g /dev/null
select t.ok('ativo não tem data', meu_acesso() is null);

\echo --- Prazo
select t.como('adm@x.com') \g /dev/null
select t.recusa('data passada', $$select acesso_salvar('e1', t.dia(-1))$$, 'entre hoje e um ano');
select t.recusa('longe demais', $$select acesso_salvar('e1', t.dia(366))$$, 'entre hoje e um ano');
select acesso_salvar('e1', t.dia(30)) \g /dev/null
select t.igual('a nova data vai por e-mail', t.sai(), 'acesso>e1 +30');
select t.ok('a mudança fica no histórico', (select count(*) = 1 from historico where colecao = 'acessos' and registro = 'e1' and depois->>'ate' = t.dia(30)::text));
select acesso_salvar('e1', t.dia(40)), acesso_salvar('e1', t.dia(30)) \g /dev/null
select t.igual('mudou e voltou: nada a avisar', t.sai(), '');
select acesso_salvar('e1', t.dia(5)) \g /dev/null
select t.igual('na última semana, um e-mail só', t.sai(), 'acesso>e1 +5');
select t.igual('e nenhum lembrete depois', t.sai(), '');
select acesso_salvar('e1', t.dia(20)) \g /dev/null
select t.sai() \g /dev/null
select t.dorme('e1', 8) \g /dev/null
select t.sai() \g /dev/null
select t.igual('oito dias antes, ainda não', t.sai(), '');
select t.dorme('e1', 7) \g /dev/null
select t.igual('sete dias antes, o lembrete', t.sai(), 'acesso_fim>e1 +7');
select t.igual('uma vez só', t.sai(), '');
select relatorio_avaliar('00000000-0000-0000-0000-000000000001', null, 'Devolvido', null, 'corrija', t.avaliado('00000000-0000-0000-0000-000000000001')) \g /dev/null
select t.igual('relatório devolvido ainda avisa', t.sai(), 'relatorio>e1');
select t.dorme('e1', 0) \g /dev/null
select t.como('e1@x.com') \g /dev/null
select t.ok('o último dia vale', meu_papel() = 'estagiario');
select t.dorme('e1', -1) \g /dev/null
select t.ok('no dia seguinte, não entra', meu_papel() is null and meu_acesso() is null and (select count(*) = 0 from relatorios) and not privado.eh_estagiario());
select t.recusa('nem lança horas', $$select horas_salvar(null, t.dia(-60), 60, 'Estudo e relatórios', '')$$, 'Conta sem acesso');
select t.como('adm@x.com') \g /dev/null
select acesso_salvar('e1', t.dia(10)) \g /dev/null
select t.como('e1@x.com') \g /dev/null
select t.ok('o acesso vencido pode voltar', meu_papel() = 'estagiario');

\echo --- Política nova, reabertura, novo estágio e dados apagados
select t.fora($$insert into politicas values (2, repeat('y', 300), now(), 'adm')$$) \g /dev/null
select t.ok('política nova pede o aceite', meu_papel() = 'aceite' and meu_acesso() is null);
select politica_aceitar(2, true, true) \g /dev/null
select t.ok('e libera depois dele', meu_papel() = 'estagiario' and meu_acesso() is not null);
select t.como('adm@x.com') \g /dev/null
select t.sai() \g /dev/null
select estagiario_reabrir('e1', t.versao('estagiarios','e1'), estagiario_reabertura('e1')->>'marca') \g /dev/null
select t.ok('reabrir apaga o prazo', t.ate('e1') is null);
select t.como('e1@x.com') \g /dev/null
select t.ok('e devolve a agenda', meu_papel() = 'estagiario' and meu_acesso() is null and minha_semana(t.dia(0)) is not null);
select t.como('adm@x.com') \g /dev/null
select estagiario_encerrar('e1', t.versao('estagiarios','e1'), 'Concluído', t.dia(0)::text, estagiario_saida('e1')->>'marca') \g /dev/null
select estagiario_novo_estagio('e1', 'e1b', 'Estágio específico', 'Canoas') \g /dev/null
select t.igual('com outro estágio aberto, o encerrado não avisa', t.sai(), '');
select t.recusa('nem muda o prazo', $$select acesso_salvar('e1', t.dia(9))$$, 'outro estágio em aberto');
select t.como('e1@x.com') \g /dev/null
select t.ok('e o aluno vai para o novo', meu_papel() = 'novo_estagio');
select t.como('adm@x.com') \g /dev/null
select estagiario_encerrar('e4', t.versao('estagiarios','e4'), 'Afastado', t.dia(0)::text, estagiario_saida('e4')->>'marca', '{}', true) \g /dev/null
select t.ok('encerrar apagando os dados não dá prazo', t.ate('e4') is null);
select t.como('e4@x.com') \g /dev/null
select t.ok('e o acesso acaba na hora', meu_papel() is null);
select t.como('adm@x.com') \g /dev/null
select acesso_salvar('e4', t.dia(9)) \g /dev/null
select estagiario_apagar_dados('e4', t.versao('estagiarios','e4')) \g /dev/null
select t.ok('apagar os dados depois também corta', t.ate('e4') is null);
