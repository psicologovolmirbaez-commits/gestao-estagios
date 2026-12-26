-- Só os serviços do banco gravam na tabela de cadastros.
-- Rodar por último, depois de publicar o site que usa os serviços da 22 e de testá-lo na conta do administrador.
-- Para voltar atrás: grant insert, update, delete on public.registros to authenticated; e criar de novo as três políticas de estrutura.sql.
begin;
revoke insert, update, delete, truncate on public.registros from anon, authenticated;
drop policy "inclusao do adm" on public.registros;
drop policy "alteracao do adm" on public.registros;
drop policy "exclusao do adm" on public.registros;
commit;
