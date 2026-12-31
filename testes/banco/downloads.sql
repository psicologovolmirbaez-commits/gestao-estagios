-- Quem baixou cópia ou planilha e quem abriu relatório.
\ir preparo.sql
insert into aceites (email, estagiario, versao, confirmou_envio, aceitou_politica) values ('e4@x.com','e4',1,true,true);
select t.fora($$insert into relatorios (id, estagiario, tipo, titulo, periodo, situacao) values ('00000000-0000-0000-0000-000000000001','e1','Relatório','Caso A','x','Enviado')$$) \g /dev/null
select t.fora($$insert into relatorio_versoes (id, relatorio, numero, nome, mime, tamanho, drive_id) values ('00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-000000000001',1,'a.pdf','application/pdf',10,'d1'),
  ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-000000000001',2,'b.pdf','application/pdf',10,'d2')$$) \g /dev/null
create function t.abriu(q text) returns bigint language sql security definer as $$ select count(*) from public.historico where acao = 'abriu' and quem = q $$;
create function t.volta(d interval) returns void language sql security definer as $$ update public.historico set quando = quando - d where acao in ('abriu','baixou') $$;
grant execute on all functions in schema t to authenticated;

select t.como('adm@x.com') \g /dev/null
set role authenticated;
\echo --- Cópia e planilha
select t.ok('nunca saiu cópia', copia_ultima() is null);
select download_registrar('estagiarios', 12) \g /dev/null
select t.ok('planilha não conta como cópia', copia_ultima() is null);
select download_registrar('copia', 214) \g /dev/null
select t.ok('cópia fica com a data', copia_ultima() > now() - interval '1 minute');
select t.ok('histórico diz quem e quanto', (select string_agg(quem || ' ' || acao || ' ' || colecao || ' ' || registro || ' ' || (depois->>'linhas'), ', ' order by id) from historico where acao = 'baixou') = 'adm@x.com baixou planilhas estagiarios 12, adm@x.com baixou copia copia 214');
select t.ok('a busca acha pela ação', historico_buscar('[{"t":"baixou","n":"","campos":[],"colecoes":[],"acoes":["baixou"]}]', null, null, null, 1, 20)->>'total' = '2');
select t.recusa('tipo desconhecido', $$select download_registrar('senhas', 1)$$, 'não reconhecido');
select t.recusa('sem quantidade', $$select download_registrar('copia', null)$$, 'não reconhecido');
select t.recusa('não volta pelo histórico', format('select historico_recuperar(%s)', (select max(id) from historico where acao = 'baixou')), 'não pode ser recuperado');

\echo --- Relatórios
select t.ok('administrador abre', arquivo_autorizar('00000000-0000-0000-0000-00000000000a') = '{"ok":true}' and arquivo_autorizar('00000000-0000-0000-0000-00000000000b') = '{"ok":true}');
select t.ok('uma linha por dia em cada relatório', t.abriu('adm@x.com') = 1);
select t.ok('com o título e o aluno', (select depois from historico where acao = 'abriu') = '{"titulo":"Caso A","estagiario":"e1"}');
select t.volta('1 day') \g /dev/null
select arquivo_autorizar('00000000-0000-0000-0000-00000000000a') \g /dev/null
select t.ok('no outro dia, outra linha', t.abriu('adm@x.com') = 2);
select t.ok('arquivo que não existe não entra', arquivo_autorizar('00000000-0000-0000-0000-00000000000c') ? 'erro' and t.abriu('adm@x.com') = 2);

\echo --- Aluno
select t.como('e1@x.com') \g /dev/null
select t.ok('abre o próprio sem registro', arquivo_autorizar('00000000-0000-0000-0000-00000000000a') = '{"ok":true}' and t.abriu('e1@x.com') = 0);
select t.recusa('não registra download', $$select download_registrar('copia', 1)$$, 'Só o administrador');
select t.recusa('não vê a data da cópia', $$select copia_ultima()$$, 'Só o administrador');
select t.como('e4@x.com') \g /dev/null
select t.ok('colega continua sem abrir', arquivo_autorizar('00000000-0000-0000-0000-00000000000a') ? 'erro');
reset role;
select t.ok('sem login, nada', not has_function_privilege('anon', 'copia_ultima()', 'execute') and not has_function_privilege('anon', 'download_registrar(text,integer)', 'execute'));

\echo --- Avaliação só da versão aberta
select t.como('adm@x.com') \g /dev/null
select t.fora($$insert into relatorios (id, estagiario, tipo, titulo, periodo, situacao) values ('00000000-0000-0000-0000-0000000000a1','e1','Relatório','Versões','x','Enviado')$$) \g /dev/null
select t.fora($$insert into relatorio_versoes (id, relatorio, numero, nome, mime, tamanho, drive_id) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1',1,'a','application/pdf',1,'d1'),('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a1',2,'b','application/pdf',1,'d2'),('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a1',3,'c','application/pdf',1,null)$$) \g /dev/null
select t.recusa('versão antiga não é aprovada', $$select relatorio_avaliar('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Aprovado', 9, 'x', t.avaliado('00000000-0000-0000-0000-0000000000a1'))$$, 'nova versão');
select t.recusa('nem fica em avaliação', $$select relatorio_avaliar('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Em avaliação', null, null, t.avaliado('00000000-0000-0000-0000-0000000000a1'))$$, 'nova versão');
select t.recusa('nem sem dizer a versão', $$select relatorio_avaliar('00000000-0000-0000-0000-0000000000a1', null, 'Aprovado', 9, 'x', t.avaliado('00000000-0000-0000-0000-0000000000a1'))$$, 'nova versão');
select relatorio_avaliar('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'Aprovado', 9, 'Bom', t.avaliado('00000000-0000-0000-0000-0000000000a1')) \g /dev/null
select t.ok('a última pronta é avaliada, e o comentário fica nela', situacao = 'Aprovado' and nota = 9 and (select string_agg(numero || coalesce(comentario, ''), ',' order by numero) from relatorio_versoes v where v.relatorio = r.id and numero < 3) = '1,2Bom') from relatorios r where id = '00000000-0000-0000-0000-0000000000a1';
\echo --- Letras com acento
select t.fora($$do $x$ begin if privado.sem_acento('Muñoz Conceição Günther') <> 'munoz conceicao gunther' then raise exception 'acento'; end if; end $x$ $$) \g /dev/null
