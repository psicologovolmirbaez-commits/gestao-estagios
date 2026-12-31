-- Histórico das alterações, pesquisa e restauração da cópia de segurança.
set check_function_bodies = off; -- uma função pode usar outra que vem depois

-- Anota no histórico o que mudou em "registros". É a única entrada: ninguém grava, muda ou apaga o histórico pela API.
create or replace function privado.anotar_historico() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare v_quem text := privado.quem();
begin
  if tg_op = 'INSERT' then
    insert into public.historico (quem, acao, colecao, registro, depois) values (v_quem, 'incluiu', new.colecao, new.id, new.dados);
  elsif tg_op = 'DELETE' then
    insert into public.historico (quem, acao, colecao, registro, antes) values (v_quem, 'excluiu', old.colecao, old.id, old.dados);
  elsif (old.colecao, old.id) is distinct from (new.colecao, new.id) then
    raise exception 'O identificador de um cadastro não muda.';
  elsif old.dados is distinct from new.dados then
    insert into public.historico (quem, acao, colecao, registro, antes, depois) values (v_quem, 'alterou', new.colecao, new.id, old.dados, new.dados);
  end if;
  return null;
end $$;

-- O mesmo para convites, relatórios e políticas.
create or replace function privado.anotar_tabela() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  v_a jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'resumo' end;
  v_d jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'resumo' end;
begin
  -- Relatório ainda subindo não conta; ao ficar pronto, entra como inclusão.
  if v_a->>'situacao' = 'Enviando' then v_a := null; end if;
  if v_d->>'situacao' = 'Enviando' then v_d := null; end if;
  if v_a is not distinct from v_d then return null; end if;
  insert into public.historico (quem, acao, colecao, registro, antes, depois)
    values (privado.quem(), case when v_a is null then 'incluiu' when v_d is null then 'excluiu' else 'alterou' end,
      tg_table_name, coalesce(v_d, v_a)->>tg_argv[0], v_a, v_d);
  return null;
end $$;

create or replace function privado.sem_acento(p text) returns text language sql immutable set search_path = '' as $$
  select translate(lower(p), 'áàâãäéèêëíìîïóòôõöúùûüçñý', 'aaaaaeeeeiiiiooooouuuucny')
$$;

-- Pesquisa e paginação do histórico. Só lê, só para o administrador, e sempre em todo o histórico, não só na página aberta.
-- Os textos da pessoa são separados em palavras pela tela (regras/busca.js), que também diz a que campos, cadastros e ações cada uma se refere, porque os rótulos moram lá.
-- p_palavras: [{"t":"telefone","n":"","campos":["estagiarios.telefone"],"colecoes":[],"acoes":[]}]. Todas precisam aparecer no registro:
-- no nome atual ou antigo, em quem mudou, em um valor de antes ou depois, no campo alterado, no cadastro ou na ação. "n" são só os números, para telefone, CEP e ramal.
-- Campo que não existia e foi gravado vazio não conta como alterado.
-- p_ancora é o último registro que existia quando a pesquisa começou: os que chegam depois não empurram as páginas.
-- O nome do aluno está em "pessoas"; os estágios e o que aponta para eles são achados por essa ligação.
create or replace function public.historico_buscar(p_palavras jsonb, p_de date, p_ate date, p_ancora bigint, p_pagina integer, p_tamanho integer) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare
  v_de timestamptz := p_de::timestamp at time zone 'America/Sao_Paulo';
  v_ate timestamptz := (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo';
  v_ancora bigint := coalesce(p_ancora, (select max(id) from public.historico), 0);
  v_pagina integer := greatest(coalesce(p_pagina, 1), 1);
  v_tamanho integer := least(greatest(coalesce(p_tamanho, 20), 1), 50);
  v_ids bigint[]; v_total bigint; v_itens jsonb; v_nomes jsonb;
begin
  perform privado.so_adm();
  if jsonb_typeof(p_palavras) is distinct from 'array' or jsonb_array_length(p_palavras) > 10 or length(p_palavras::text) > 20000 then raise exception 'Pesquise com até 10 palavras.'; end if;
  if p_palavras = '[]' then
    select count(*) into v_total from public.historico h where h.id <= v_ancora and (v_de is null or h.quando >= v_de) and (v_ate is null or h.quando < v_ate);
    select array_agg(x.id) into v_ids from (select h.id from public.historico h where h.id <= v_ancora and (v_de is null or h.quando >= v_de) and (v_ate is null or h.quando < v_ate)
      order by h.id desc limit v_tamanho offset (v_pagina - 1)::bigint * v_tamanho) x;
  else
    with palavras as materialized (
      select x.*, array(
          with p as (select r.id from public.registros r where r.colecao = 'pessoas' and privado.sem_acento(r.dados->>'nome') like x.texto
            union select a.registro from public.historico a where a.colecao = 'pessoas' and a.acao <> 'incluiu' and privado.sem_acento(a.antes->>'nome') like x.texto)
          select id from p
          union select r.id from public.registros r where r.colecao = 'estagiarios' and r.dados->>'pessoa' in (select id from p)
          union select a.registro from public.historico a where a.colecao = 'estagiarios' and a.acao = 'excluiu' and a.antes->>'pessoa' in (select id from p)
          union select r.id from public.registros r where r.colecao in ('pacientes','faculdades') and privado.sem_acento(r.dados->>'nome') like x.texto
          union select a.registro from public.historico a where a.colecao in ('pacientes','faculdades') and a.acao <> 'incluiu' and privado.sem_acento(a.antes->>'nome') like x.texto) ids
      from (select '%' || replace(replace(replace(privado.sem_acento(e->>'t'), '\', '\\'), '%', '\%'), '_', '\_') || '%' texto,
          case when e->>'n' ~ '^\d{3,}$' then '%' || (e->>'n') || '%' end numero,
          array(select jsonb_array_elements_text(e->'campos')) campos, array(select jsonb_array_elements_text(e->'colecoes')) colecoes, array(select jsonb_array_elements_text(e->'acoes')) acoes
        from jsonb_array_elements(p_palavras) e) x),
    linhas as materialized (
      select h.id, h.colecao, h.acao, m.campos, m.numeros,
        privado.sem_acento(concat_ws(E'\n', h.quem, d.v->>'nome', d.v->>'titulo', d.v->>'data', case h.colecao when 'convites' then d.v->>'email' when 'reunioes' then d.v->>'tipo' end, m.textos)) texto,
        m.ligados || array_remove(array[h.registro, d.v->>'pessoa', d.v->>'paciente', d.v->>'estagiario'], null) ligados
      from public.historico h cross join lateral (select coalesce(h.depois, h.antes) v) d cross join lateral (
        select array_agg(h.colecao || '.' || c.key) campos,
          string_agg(case c.key when 'arquivo' then c.value->>'nome' else c.value #>> '{}' end, E'\n')
            filter (where c.key not in ('id','pessoa','paciente','estagiario','faculdade','serie','presentes','texto','grupo','criado_em','expira_em','enviado_em')) textos,
          string_agg(c.value #>> '{}', ' ') filter (where c.key in ('telefone','urgTel','coordTel','coordRamal','cep')) numeros,
          coalesce(array_agg(c.value #>> '{}') filter (where c.key in ('paciente','estagiario','faculdade')), '{}')
            || array(select jsonb_array_elements_text(p.value) from (values (h.antes->'presentes'), (h.depois->'presentes')) p(value) where h.colecao = 'reunioes' and jsonb_typeof(p.value) = 'array') ligados
        from (select a.key, a.value from jsonb_each(h.depois) a where coalesce(a.value #>> '{}', '') <> coalesce(h.antes->>a.key, '')
          union all select b.key, b.value from jsonb_each(h.antes) b where coalesce(b.value #>> '{}', '') <> coalesce(h.depois->>b.key, '')) c) m
      where h.id <= v_ancora and (v_de is null or h.quando >= v_de) and (v_ate is null or h.quando < v_ate)),
    achados as materialized (
      select l.id from linhas l where not exists (select 1 from palavras p where not (
        l.texto like p.texto or coalesce(l.numeros like p.numero, false) or l.ligados && p.ids or l.colecao = any (p.colecoes) or l.acao = any (p.acoes)
        or (l.acao = 'alterou' and coalesce(l.campos && p.campos, false)))))
    select (select count(*) from achados), array(select a.id from achados a order by a.id desc limit v_tamanho offset (v_pagina - 1)::bigint * v_tamanho) into v_total, v_ids;
  end if;
  select coalesce(jsonb_agg(to_jsonb(h) order by h.id desc), '[]') into v_itens from public.historico h where h.id = any (v_ids);
  -- Nome de quem já foi excluído, para a linha não ficar sem identificação.
  select coalesce(jsonb_object_agg(x.registro, x.nome), '{}') into v_nomes from (
    select distinct on (e.registro) e.registro, case e.colecao when 'estagiarios' then coalesce(privado.dados_de('pessoas', e.antes->>'pessoa')->>'nome',
        (select p.antes->>'nome' from public.historico p where p.colecao = 'pessoas' and p.registro = e.antes->>'pessoa' and p.acao = 'excluiu' order by p.id desc limit 1))
      else e.antes->>'nome' end nome from public.historico e
    where e.acao = 'excluiu' and e.colecao in ('estagiarios','pacientes','faculdades')
      and e.registro in (select y.i from public.historico h cross join lateral (values (h.antes), (h.depois)) d(v) cross join lateral (
          select h.registro i union all select d.v->>'paciente' union all select d.v->>'estagiario' union all select d.v->>'faculdade'
          union all select jsonb_array_elements_text(case when jsonb_typeof(d.v->'presentes') = 'array' then d.v->'presentes' else '[]' end)) y where h.id = any (v_ids))
      and not exists (select 1 from public.registros r where r.colecao = e.colecao and r.id = e.registro)
    order by e.registro, e.id desc) x where x.nome is not null;
  return jsonb_build_object('total', v_total, 'ancora', v_ancora, 'itens', v_itens, 'nomes', v_nomes);
end $$;

-- Volta um cadastro ao que era antes de uma alteração ou exclusão do histórico, com as regras de hoje. Os dados saem do histórico, não da tela.
create or replace function public.historico_recuperar(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare h public.historico; v jsonb; v_atual timestamptz;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select * into h from public.historico where id = p_id;
  if h.antes is null or h.colecao not in ('pessoas','estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos','horas') then raise exception 'Este registro não pode ser recuperado.'; end if;
  if h.colecao = 'pessoas' and privado.dados_de('pessoas', h.registro) is null then raise exception 'Recupere o estágio desta pessoa. Os dados pessoais voltam junto.'; end if;
  if h.colecao = 'estagiarios' then perform privado.pessoa_voltar(h.antes->>'pessoa'); end if;
  v_atual := privado.versao_de(h.colecao, h.registro);
  if v_atual is null then
    perform privado.conferir_volta(h.colecao, h.antes);
    -- O "Desfazer", logo depois da exclusão, não passa por aqui: só devolve a agenda como estava.
    if h.colecao in ('atendimentos', 'supervisoes') then perform privado.conferir_ativos(h.colecao, h.antes); end if;
  end if;
  v := privado.conferido(h.colecao, h.antes, h.antes, true);
  perform privado.gravar_evento(h.colecao, h.registro, v, v_atual);
  return jsonb_build_object('sem_arquivo', h.antes->>'arquivo' is not null and v->>'arquivo' is null);
end $$;

-- Restaura a cópia de segurança inteira, ou nada. Choque de horário não impede, para a cópia servir em uma emergência: volta contado, para conferência.
-- p_criada é a data da cópia. O que foi apagado a pedido da pessoa depois dela não volta: o campo fica como está hoje, e o cadastro apagado inteiro é pulado.
-- Sem a data, a cópia conta como antiga.
create or replace function public.copia_restaurar(p_registros jsonb, p_criada timestamptz default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; a privado.apagados; v jsonb; v_n integer := 0; v_eventos text[] := '{}'; v_regra text;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  perform set_config('app.sem_aviso', '1', true); -- voltar uma cópia não manda e-mail a ninguém
  if jsonb_typeof(p_registros) is distinct from 'array' then raise exception 'Este arquivo não é uma cópia de segurança válida.'; end if;
  -- As pessoas entram antes, porque os estágios apontam para elas.
  for r in select x->>'colecao' as colecao, x->>'id' as id, x->'dados' as dados from jsonb_array_elements(p_registros) x order by x->>'colecao' is distinct from 'pessoas' loop
    if r.colecao is null or r.id is null or r.id !~ '^[A-Za-z0-9_-]{1,80}$' or r.colecao not in ('pessoas','estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos','horas','config')
      or (r.colecao = 'config' and r.id <> 'supervisao') then raise exception 'A cópia tem um cadastro que o sistema não reconhece. Nada foi restaurado.'; end if;
    if jsonb_typeof(r.dados) is distinct from 'object' or not privado.formato_certo(r.colecao, r.dados) then raise exception 'Esta cópia é de outra versão do sistema. Nada foi restaurado.'; end if;
    select * into a from privado.apagados where colecao = r.colecao and id = r.id and quando > coalesce(p_criada, '-infinity');
    if a.id is not null and a.campos is null then continue; end if;
    if a.id is not null then r.dados := r.dados || privado.so_campos(coalesce(privado.dados_de(r.colecao, r.id), privado.modelo(r.colecao)), a.campos); end if;
    begin
      v := privado.conferido(r.colecao, r.dados, r.dados, true);
      insert into public.registros (colecao, id, dados, atualizado_em) values (r.colecao, r.id, v, clock_timestamp())
        on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = excluded.atualizado_em;
    exception
      when unique_violation then
        get stacked diagnostics v_regra = constraint_name;
        if v_regra = 'registros_email_unico' then raise exception 'Nada foi restaurado. O e-mail de "%" já está em outra ficha.', r.dados->>'nome'; end if;
        raise exception 'Nada foi restaurado. %', privado.aviso_repetido(v_regra);
      when raise_exception or check_violation then raise exception 'Nada foi restaurado. Problema em "%", de %: %', coalesce(r.dados->>'nome', r.dados->>'titulo', r.dados->>'data', r.id), r.colecao, case when sqlstate = 'P0001' then sqlerrm else 'dados inválidos.' end;
    end;
    v_n := v_n + 1;
    if r.colecao in ('atendimentos', 'supervisoes') and v->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text then v_eventos := v_eventos || (r.colecao || '/' || r.id); end if;
  end loop;
  return jsonb_build_object('total', v_n, 'choques', (select count(*) from public.registros where colecao || '/' || id = any (v_eventos) and privado.choque(colecao, id, dados) is not null));
end $$;

-- Quem baixou a cópia de segurança ou uma planilha. O arquivo é montado no navegador, então quem anota é o site, antes de baixar.
create or replace function public.download_registrar(p_tipo text, p_linhas integer) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  if coalesce(p_tipo, '') <> all (array['copia','estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos']) or p_linhas is null or p_linhas < 0 then
    raise exception 'Download não reconhecido.'; end if;
  insert into public.historico (quem, acao, colecao, registro, depois)
    values (privado.quem(), 'baixou', case p_tipo when 'copia' then 'copia' else 'planilhas' end, p_tipo, jsonb_build_object('linhas', p_linhas));
end $$;

-- Quando saiu a última cópia de segurança, para o lembrete. Nulo se nunca saiu.
create or replace function public.copia_ultima() returns timestamptz language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  return (select max(quando) from public.historico where colecao = 'copia');
end $$;
