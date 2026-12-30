-- Avisos por e-mail. O banco só anota o que mudou; quem envia é o script do Google, que busca a fila a cada 5 minutos.
-- A fila guarda como a pessoa conhecia o cadastro antes da mudança ("antes"). Na hora do envio, isso é comparado com o cadastro de agora:
-- o que foi desfeito não vira e-mail, e várias mudanças seguidas viram um só. Nada de paciente entra na fila nem sai daqui.
set check_function_bodies = off; -- uma função pode usar outra que vem depois

create or replace function privado.aviso_anotar(p_tipo text, p_registro text, p_para text, p_antes jsonb) returns void language sql volatile security definer set search_path = '' as $$
  -- O "do update" não muda nada: só faz o envio esperar esta gravação terminar, para não ler o cadastro antigo.
  insert into privado.avisos as a (tipo, registro, para, antes) values (p_tipo, p_registro, p_para, p_antes)
    on conflict (tipo, registro, para) where tentativas = 0 do update set registro = a.registro
$$;

-- O horário de um atendimento na agenda de um estagiário. Nulo quando não está nela: é de outro, foi cancelado ou não existe.
create or replace function privado.aviso_horario(p jsonb, p_est text) returns jsonb language sql immutable set search_path = '' as $$
  select case when p->>'estagiario' = p_est and p->>'situacao' <> 'Cancelado' then privado.so_campos(p, array['data', 'hora', 'clinica']) end
$$;

create or replace function privado.aviso_futuro(p jsonb) returns boolean language sql stable set search_path = '' as $$
  select coalesce(concat(p->>'data', ' ', p->>'hora') > to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI'), false)
$$;

-- Anota o que pode virar aviso. Só vale o que alguém fez pelo site, e quem fez não é avisado.
-- Uma falha aqui nunca impede a gravação: o cadastro é salvo e só o aviso se perde.
create or replace function privado.avisar() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_a jsonb; v_d jsonb; v_id text; v_est text; v_adm boolean;
begin
  if privado.email_google() is null or coalesce(current_setting('app.sem_aviso', true), '') <> ''
    or not exists (select 1 from privado.ajustes where chave = 'avisos_email' and ligado) then return null; end if;
  v_adm := privado.eh_adm();
  if tg_table_name = 'pedidos_exclusao' then
    if not v_adm then perform privado.aviso_anotar('saida', new.estagiario, 'responsavel', null); end if;
    return null;
  end if;
  -- No encerramento não há data anterior. Mudar só a marca do lembrete não chega aqui.
  if tg_table_name = 'acessos' then
    if v_adm and (tg_op = 'INSERT' or new.ate <> old.ate) then perform privado.aviso_anotar('acesso', new.estagiario, new.estagiario, case when tg_op = 'UPDATE' then jsonb_build_object('ate', old.ate) end); end if;
    return null;
  end if;
  if tg_table_name = 'relatorios' then
    if v_adm and new.situacao = 'Devolvido' and old.situacao <> 'Devolvido' then perform privado.aviso_anotar('relatorio', new.id::text, new.estagiario, null); end if;
    return null;
  end if;
  if tg_op <> 'INSERT' then v_a := old.dados; v_id := old.id; end if;
  if tg_op <> 'DELETE' then v_d := new.dados; v_id := new.id; end if;
  case coalesce(new.colecao, old.colecao)
    when 'estagiarios' then
      if not v_adm and v_d->>'status' = 'Aguardando autorização' and v_a->>'status' is distinct from 'Aguardando autorização' then perform privado.aviso_anotar('cadastro', v_id, 'responsavel', null); end if;
    when 'atendimentos' then
      if not v_adm then return null; end if;
      -- Trocar o estagiário de um atendimento avisa os dois.
      for v_est in select distinct e from unnest(array[v_a->>'estagiario', v_d->>'estagiario']) e where e <> '' loop
        if privado.aviso_horario(v_a, v_est) is distinct from privado.aviso_horario(v_d, v_est) then perform privado.aviso_anotar('atendimento', v_id, v_est, privado.aviso_horario(v_a, v_est)); end if;
      end loop;
    when 'supervisoes' then
      v_a := privado.so_campos(v_a, array['estagiario', 'data', 'hora', 'forma', 'clinica', 'situacao']);
      v_d := privado.so_campos(v_d, array['estagiario', 'data', 'hora', 'forma', 'clinica', 'situacao']);
      if v_adm then
        for v_est in select distinct e from unnest(array[v_a->>'estagiario', v_d->>'estagiario']) e where e <> '' loop
          if v_a is distinct from v_d then perform privado.aviso_anotar('supervisao', v_id, v_est, case when v_a->>'estagiario' = v_est then v_a - 'estagiario' end); end if;
        end loop;
      else
        -- O estagiário mexeu nela, então já sabe como está.
        delete from privado.avisos where tipo = 'supervisao' and registro = v_id and para = coalesce(v_d, v_a)->>'estagiario' and tentativas = 0;
        if v_a->>'situacao' = 'Confirmada' and v_d->>'situacao' = 'Cancelada' then perform privado.aviso_anotar('supervisao_cancelada', v_id, 'responsavel', null); end if;
      end if;
    else null;
  end case;
  return null;
exception when others then
  raise warning 'aviso não anotado: %', sqlerrm;
  return null;
end $$;

-- Falha que ninguém resolve na tela: anota no histórico, uma vez por hora para cada tipo, e avisa o responsável por e-mail.
-- O e-mail só se repete depois de um dia inteiro sem aquela falha. Guarda só o tipo e a hora, nada de quem usava ou do que fazia.
create or replace function public.falha_registrar(p_tipo text) returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_nome text := case p_tipo when 'drive' then 'Google Drive' when 'email' then 'E-mail' when 'servidor' then 'Servidor' end; v_ultima timestamptz;
begin
  if v_nome is null then raise exception 'Tipo de falha desconhecido.'; end if;
  perform pg_advisory_xact_lock(hashtext('falha ' || p_tipo));
  select max(quando) into v_ultima from public.historico where colecao = 'falhas' and registro = p_tipo;
  if v_ultima > now() - interval '1 hour' then return; end if;
  insert into public.historico (quem, acao, colecao, registro, depois) values ('Sistema', 'falhou', 'falhas', p_tipo, jsonb_build_object('nome', v_nome));
  if v_ultima > now() - interval '24 hours' or not exists (select 1 from privado.ajustes where chave = 'avisos_email' and ligado) then return; end if;
  perform privado.aviso_anotar('falha', p_tipo, 'responsavel', null);
end $$;

-- O e-mail que um aviso da fila gera agora: qual texto e, na supervisão, a data e a hora. Nulo quando não há mais o que avisar.
create or replace function privado.aviso_atual(a privado.avisos) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; b jsonb := a.antes; v_texto text;
begin
  if a.tipo = 'falha' then return '{"texto":"falha"}'; end if;
  if a.tipo = 'saida' then return (select '{"texto":"saida"}'::jsonb from public.pedidos_exclusao where estagiario = a.registro); end if;
  if a.tipo = 'relatorio' then return (select '{"texto":"relatorio"}'::jsonb from public.relatorios where id::text = a.registro and situacao = 'Devolvido'); end if;
  if a.tipo in ('acesso', 'acesso_fim') then
    return (select jsonb_build_object('texto', case when a.tipo = 'acesso_fim' then 'acesso_fim' when b is null then 'encerrado' else 'acesso' end, 'data', x.ate)
      from public.acessos x where x.estagiario = a.registro and (b is null or x.ate::text <> b->>'ate')); end if;
  if a.tipo = 'cadastro' then return (select '{"texto":"cadastro"}'::jsonb where privado.dados_de('estagiarios', a.registro)->>'status' = 'Aguardando autorização'); end if;
  if a.tipo = 'atendimento' then
    v := privado.aviso_horario(privado.dados_de('atendimentos', a.registro), a.para);
    return (select '{"texto":"atendimento"}'::jsonb where v is distinct from b and (privado.aviso_futuro(v) or privado.aviso_futuro(b)));
  end if;
  v := privado.dados_de('supervisoes', a.registro);
  if a.tipo = 'supervisao_cancelada' then
    if v->>'situacao' = 'Cancelada' and privado.aviso_futuro(v) then return jsonb_build_object('texto', a.tipo, 'data', v->>'data', 'hora', v->>'hora'); end if;
    return null;
  end if;
  -- Supervisão, para o estagiário. A excluída por erro de registro fica só na tela.
  if v is null then return null; end if;
  if v->>'estagiario' <> a.para then v := b || '{"situacao":"Cancelada"}'; end if;
  if v->>'situacao' = 'Confirmada' and privado.so_campos(v, array['data', 'hora', 'forma', 'clinica', 'situacao']) is distinct from b then v_texto := 'confirmada'; b := v;
  elsif v->>'situacao' = 'Recusada' and b->>'situacao' in ('Pedida', 'Confirmada') then v_texto := 'recusada';
  elsif v->>'situacao' = 'Cancelada' and b->>'situacao' in ('Pedida', 'Confirmada') then v_texto := 'cancelada'; end if;
  -- Recusada e cancelada citam o horário que o estagiário conhecia.
  if v_texto is null or not privado.aviso_futuro(b) then return null; end if;
  return jsonb_build_object('texto', 'supervisao_' || v_texto || '_aluno', 'data', b->>'data', 'hora', b->>'hora');
end $$;

-- Para quem vai. O estagiário só recebe enquanto tem acesso ao sistema. Depois do encerramento, só o que ele ainda alcança: a agenda, não.
create or replace function privado.aviso_email(p_para text, p_tipo text) returns text language sql stable security definer set search_path = '' as $$
  select case when p_para = 'responsavel' then (select email from privado.administradores where responsavel)
    else (select lower(trim(dados->>'email')) from privado.fichas where id = p_para and dados->>'email' <> '' and privado.portal_ligado()
      and (dados->>'status' = 'Ativo' or (p_tipo in ('acesso', 'acesso_fim', 'relatorio') and id = privado.encerrado_de(lower(trim(dados->>'email')))))) end
$$;

-- Entrega os e-mails a enviar. Avisos iguais para a mesma pessoa vêm juntos. O que não for confirmado volta em 10 min, 40 min, 1 h 30, e assim por diante, até completar 24 horas.
create or replace function public.avisos_pegar() returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare a privado.avisos; v_ids bigint[]; v jsonb; v_lista jsonb := '[]'; v_perdeu boolean;
begin
  -- O que não saiu em 24 horas é descartado e conta como falha, menos o próprio aviso de falha.
  with velhos as (delete from privado.avisos where criado_em < now() - interval '24 hours' returning tipo)
    select bool_or(tipo <> 'falha') into v_perdeu from velhos;
  if v_perdeu then perform public.falha_registrar('email'); end if;
  -- Na última semana de acesso, um lembrete para cada data. Quem reabriu ou começou outro estágio não recebe: aviso_email confere.
  if exists (select 1 from privado.ajustes where chave = 'avisos_email' and ligado) then
    with vence as (update public.acessos set lembrado = ate where ate between privado.hoje()::date and privado.hoje()::date + 7 and lembrado is distinct from ate returning estagiario)
      insert into privado.avisos (tipo, registro, para) select 'acesso_fim', estagiario, estagiario from vence on conflict do nothing; end if;
  with vez as (select id from privado.avisos where proxima <= now() order by id limit 100 for update skip locked),
    foi as (update privado.avisos x set tentativas = x.tentativas + 1, proxima = now() + (x.tentativas + 1) ^ 2 * interval '10 minutes' from vez where x.id = vez.id returning x.id)
    select array_agg(id) into v_ids from foi;
  for a in select * from privado.avisos where id = any (v_ids) order by id loop
    v := privado.aviso_atual(a) || jsonb_build_object('para', privado.aviso_email(a.para, a.tipo));
    if v->>'para' is null then delete from privado.avisos where id = a.id; continue; end if;
    v_lista := v_lista || (v || jsonb_build_object('id', a.id));
  end loop;
  return (select coalesce(jsonb_agg(m || jsonb_build_object('ids', ids) order by ids), '[]')
    from (select x - 'id' as m, jsonb_agg(x->'id' order by x->'id') as ids from jsonb_array_elements(v_lista) x group by 1) y);
end $$;

create or replace function public.avisos_enviados(p_ids bigint[]) returns void language sql volatile security definer set search_path = '' as $$
  delete from privado.avisos where id = any (p_ids) and tentativas > 0
$$;
