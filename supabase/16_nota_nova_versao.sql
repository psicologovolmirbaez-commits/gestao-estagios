-- Uma nova versão do relatório começa sem nota nem comentário. O comentário anterior continua na versão a que se refere.
-- Rodar depois de 15_realizado_automatico.sql.
begin;
create or replace function public.relatorio_confirmar(p_versao uuid, p_drive text) returns boolean
  language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select r.id into v from public.relatorios r join public.relatorio_versoes w on w.relatorio = r.id
    where w.id = p_versao and w.drive_id is null and r.situacao in ('Enviando','Enviado','Devolvido') for update of r;
  if v is null or coalesce(p_drive, '') = '' then return false; end if;
  perform privado.assinar_como_dono(v);
  update public.relatorio_versoes set drive_id = p_drive where id = p_versao;
  update public.relatorios set situacao = 'Enviado', enviado_em = now(), nota = null, comentario = null, avaliado_em = null where id = v;
  return true;
end $$;
commit;
