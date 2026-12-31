-- Relatórios: envio, avaliação e arquivo. O arquivo fica no Drive; aqui ficam as versões.
set check_function_bodies = off; -- uma função pode usar outra que vem depois

create or replace function privado.versao_pronta(p_versao uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.relatorio_versoes where id = p_versao and drive_id is not null)
$$;

create or replace function privado.assinar_como_dono(p_relatorio uuid) returns void language sql volatile security definer set search_path = '' as $$
  select set_config('app.quem', coalesce((select r.dados->>'email' from public.relatorios x join privado.fichas r on r.id = x.estagiario where x.id = p_relatorio), ''), true)
$$;

-- Confere quem envia e reserva o lugar. A função do servidor chama com o login do estagiário, guarda o arquivo e confirma.
-- Cada tipo de estágio só cria os seus relatórios: semanal e seminário no básico, relatório no específico. As opções também estão em telas/pecas-relatorio.js.
create or replace function public.relatorio_reservar(p_relatorio uuid, p_tipo text, p_titulo text, p_periodo text, p_sem_pacientes boolean, p_ext text, p_mime text, p_tamanho integer) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v_est text := privado.meu_estagio(); v public.relatorios; v_f jsonb; v_n integer; v_ver uuid; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_nome text;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if p_relatorio is null and p_tipo is null then raise exception 'Escolha o tipo do relatório.'; end if;
  if p_sem_pacientes is not true then raise exception 'Confirme a orientação sobre citar pacientes.'; end if;
  if p_ext not in ('pdf','docx','odt') then raise exception 'Envie o arquivo em PDF, .docx ou .odt.'; end if;
  if not privado.limitar('envio:' || v_est || ':' || v_hoje, 10, 86400) then
    return jsonb_build_object('erro', 'Você atingiu o limite de 10 envios por dia. Tente amanhã.'); end if;
  delete from public.relatorio_versoes w using public.relatorios r where w.relatorio = r.id and r.estagiario = v_est and w.drive_id is null and w.criada_em < now() - interval '10 minutes';
  delete from public.relatorios r where r.estagiario = v_est and r.situacao = 'Enviando' and not exists (select 1 from public.relatorio_versoes w where w.relatorio = r.id);
  if p_relatorio is null then
    if p_tipo <> all (case when (select dados->>'tipo' from public.registros where colecao = 'estagiarios' and id = v_est) = 'Estágio básico'
      then array['Semanal','Seminário'] else array['Relatório'] end) then
      raise exception 'Este tipo de relatório não é do seu estágio.'; end if;
    insert into public.relatorios (estagiario, tipo, titulo, periodo) values (v_est, p_tipo, trim(p_titulo), trim(p_periodo)) returning * into v;
  else
    select * into v from public.relatorios where id = p_relatorio and estagiario = v_est for update;
    if v.id is null or v.situacao not in ('Enviado','Devolvido') then raise exception 'Este relatório não aceita uma nova versão agora.'; end if;
    if exists (select 1 from public.relatorio_versoes where relatorio = v.id and drive_id is null) then raise exception 'Já há um envio deste relatório em andamento. Aguarde alguns minutos.'; end if;
  end if;
  select dados into v_f from privado.fichas where id = v_est;
  select coalesce(max(numero), 0) + 1 into v_n from public.relatorio_versoes where relatorio = v.id;
  v_nome := v_hoje || '_' || trim(regexp_replace(v.titulo, '[\\/:*?"<>|[:cntrl:]]', '-', 'g')) || '_v' || v_n || '.' || p_ext;
  insert into public.relatorio_versoes (relatorio, numero, nome, mime, tamanho) values (v.id, v_n, v_nome, p_mime, p_tamanho) returning id into v_ver;
  return jsonb_build_object('versao', v_ver, 'relatorio', v.id, 'nome', v_nome, 'caminho', jsonb_build_array('Relatórios', v_f->>'clinica',
    extract(year from v.criado_em at time zone 'America/Sao_Paulo') || '-' || case when extract(month from v.criado_em at time zone 'America/Sao_Paulo') <= 6 then 1 else 2 end,
    regexp_replace((v_f->>'nome') || ' (' || (v_f->>'email') || ')', '[\\/:*?"<>|[:cntrl:]]', '-', 'g'), v.tipo));
end $$;

-- Esta e as três seguintes (desistir, arquivo_local e apagar) só rodam no servidor (service_role), nunca pelo navegador.
-- Uma nova versão começa sem nota nem comentário. O comentário anterior continua na versão a que se refere.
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

create or replace function public.relatorio_desistir(p_versao uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  delete from public.relatorio_versoes where id = p_versao and drive_id is null returning relatorio into v;
  delete from public.relatorios where id = v and situacao = 'Enviando';
end $$;

create or replace function public.arquivo_local(p_versao uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('drive', drive_id, 'nome', nome, 'mime', mime) from public.relatorio_versoes where id = p_versao and drive_id is not null
$$;

create or replace function public.relatorio_apagar(p_id uuid, p_quem text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform set_config('app.quem', p_quem, true);
  select coalesce(jsonb_agg(drive_id) filter (where drive_id is not null), '[]') into v from public.relatorio_versoes where relatorio = p_id;
  delete from public.relatorios where id = p_id;
  return v;
end $$;

-- Só quem enviou e o administrador recebem 'ok'. A recusa é igual para arquivo alheio e inexistente.
-- O administrador que abre o arquivo de um aluno fica no histórico, uma vez por dia em cada relatório.
create or replace function public.arquivo_autorizar(p_versao uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v public.relatorios;
begin
  if not privado.limitar('abrir:' || coalesce(auth.uid()::text, ''), 60, 600) then return jsonb_build_object('erro', 'Muitos arquivos abertos em pouco tempo. Aguarde 10 minutos.'); end if;
  select r.* into v from public.relatorio_versoes w join public.relatorios r on r.id = w.relatorio
    where w.id = p_versao and w.drive_id is not null and (privado.eh_adm() or r.estagiario = privado.meu_estagio());
  if v.id is null then return jsonb_build_object('erro', 'Arquivo não disponível.'); end if;
  if privado.eh_adm() and not exists (select 1 from public.historico h where h.colecao = 'relatorios' and h.registro = v.id::text and h.acao = 'abriu'
    and h.quem = privado.quem() and h.quando >= date_trunc('day', now(), 'America/Sao_Paulo')) then
    insert into public.historico (quem, acao, colecao, registro, depois)
      values (privado.quem(), 'abriu', 'relatorios', v.id, jsonb_build_object('estagiario', v.estagiario, 'titulo', v.titulo));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- p_versao é a versão que o psicólogo tinha aberta, e p_avaliado, a data da última avaliação que ele viu. Se o aluno enviou outra ou alguém avaliou depois, nada é gravado.
-- "Em avaliação" só marca que o arquivo foi visto, e não desfaz uma avaliação. Devolve a situação em que ficou.
create or replace function public.relatorio_avaliar(p_id uuid, p_versao uuid, p_situacao text, p_nota numeric, p_comentario text, p_avaliado timestamptz) returns text
  language plpgsql security definer set search_path = '' as $$
declare v public.relatorios; v_c text := nullif(trim(p_comentario), ''); v_ultima uuid;
begin
  perform privado.so_adm();
  select * into v from public.relatorios where id = p_id and situacao <> 'Enviando' for update;
  if v.id is null then raise exception 'Relatório não encontrado.'; end if;
  select id into v_ultima from public.relatorio_versoes where relatorio = p_id and drive_id is not null order by numero desc limit 1;
  if v_ultima is distinct from p_versao then raise exception 'O aluno enviou uma nova versão deste relatório. Abra de novo para avaliar.'; end if;
  if p_situacao not in ('Em avaliação','Devolvido','Aprovado') then raise exception 'Situação inválida.'; end if;
  if p_situacao = 'Em avaliação' then
    if v.situacao <> 'Enviado' then return v.situacao; end if;
    update public.relatorios set situacao = p_situacao where id = p_id;
    return p_situacao;
  end if;
  if v.avaliado_em is distinct from p_avaliado then raise exception 'Este relatório foi avaliado depois que você abriu. Abra de novo para ver como está.'; end if;
  if p_situacao = 'Devolvido' and v_c is null then raise exception 'Escreva o que precisa ser corrigido.'; end if;
  update public.relatorios set situacao = p_situacao, nota = p_nota, comentario = v_c, avaliado_em = clock_timestamp() where id = p_id;
  update public.relatorio_versoes set comentario = v_c where id = v_ultima;
  return p_situacao;
end $$;

-- Nomes de quem fez o relatório semanal junto. É só uma informação para o psicólogo: os colegas não ganham acesso ao relatório.
create or replace function public.relatorio_colegas(p_id uuid, p_colegas text) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if length(trim(p_colegas)) > 300 then raise exception 'Use até 300 letras nos nomes dos colegas.'; end if;
  update public.relatorios set colegas = nullif(trim(p_colegas), '')
    where id = p_id and estagiario = privado.meu_estagio() and tipo = 'Semanal' and situacao <> 'Enviando';
  if not found then raise exception 'Relatório não encontrado.'; end if;
end $$;
