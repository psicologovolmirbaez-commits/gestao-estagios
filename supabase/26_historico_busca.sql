-- Pesquisa e paginação do histórico. Só lê, só para o administrador, e sempre em todo o histórico, não só na página aberta.
-- Os textos da pessoa são separados em palavras pela tela (listas.js), que também diz a que campos, cadastros e ações cada uma se refere, porque os rótulos moram lá.
begin;
create function privado.sem_acento(p text) returns text language sql immutable set search_path = '' as $$
  select translate(lower(p), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc')
$$;

-- p_palavras: [{"t":"telefone","n":"","campos":["estagiarios.telefone"],"colecoes":[],"acoes":[]}]. Todas precisam aparecer no registro:
-- no nome atual ou antigo, em quem mudou, em um valor de antes ou depois, no campo alterado, no cadastro ou na ação. "n" são só os números, para telefone, CEP e ramal.
-- p_ancora é o último registro que existia quando a pesquisa começou: os que chegam depois não empurram as páginas.
create function public.historico_buscar(p_palavras jsonb, p_de date, p_ate date, p_ancora bigint, p_pagina integer, p_tamanho integer) returns jsonb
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
          select r.id from public.registros r where r.colecao in ('estagiarios','pacientes','faculdades') and privado.sem_acento(r.dados->>'nome') like x.texto
          union select a.registro from public.historico a where a.colecao in ('estagiarios','pacientes','faculdades') and a.acao <> 'incluiu' and privado.sem_acento(a.antes->>'nome') like x.texto) ids
      from (select '%' || replace(replace(replace(privado.sem_acento(e->>'t'), '\', '\\'), '%', '\%'), '_', '\_') || '%' texto,
          case when e->>'n' ~ '^\d{3,}$' then '%' || (e->>'n') || '%' end numero,
          array(select jsonb_array_elements_text(e->'campos')) campos, array(select jsonb_array_elements_text(e->'colecoes')) colecoes, array(select jsonb_array_elements_text(e->'acoes')) acoes
        from jsonb_array_elements(p_palavras) e) x),
    linhas as materialized (
      select h.id, h.colecao, h.acao, m.campos, m.numeros,
        privado.sem_acento(concat_ws(E'\n', h.quem, d.v->>'nome', d.v->>'titulo', d.v->>'data', case h.colecao when 'convites' then d.v->>'email' when 'reunioes' then d.v->>'tipo' end, m.textos)) texto,
        m.ligados || array_remove(array[h.registro, d.v->>'paciente', d.v->>'estagiario'], null) ligados
      from public.historico h cross join lateral (select coalesce(h.depois, h.antes) v) d cross join lateral (
        select array_agg(h.colecao || '.' || c.key) campos,
          string_agg(case c.key when 'arquivo' then c.value->>'nome' else c.value #>> '{}' end, E'\n')
            filter (where c.key not in ('id','pessoa','paciente','estagiario','faculdade','presentes','texto','grupo','criado_em','expira_em','enviado_em')) textos,
          string_agg(c.value #>> '{}', ' ') filter (where c.key in ('telefone','urgTel','coordTel','coordRamal','cep')) numeros,
          coalesce(array_agg(c.value #>> '{}') filter (where c.key in ('paciente','estagiario','faculdade')), '{}')
            || array(select jsonb_array_elements_text(p.value) from (values (h.antes->'presentes'), (h.depois->'presentes')) p(value) where h.colecao = 'reunioes' and jsonb_typeof(p.value) = 'array') ligados
        from (select a.key, a.value from jsonb_each(h.depois) a where a.value is distinct from h.antes->a.key
          union all select b.key, b.value from jsonb_each(h.antes) b where b.value is distinct from h.depois->b.key) c) m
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
    select distinct on (e.registro) e.registro, e.antes->>'nome' nome from public.historico e
    where e.acao = 'excluiu' and e.colecao in ('estagiarios','pacientes','faculdades')
      and e.registro in (select y.i from public.historico h cross join lateral (values (h.antes), (h.depois)) d(v) cross join lateral (
          select d.v->>'paciente' i union all select d.v->>'estagiario' union all select d.v->>'faculdade'
          union all select jsonb_array_elements_text(case when jsonb_typeof(d.v->'presentes') = 'array' then d.v->'presentes' else '[]' end)) y where h.id = any (v_ids))
      and not exists (select 1 from public.registros r where r.colecao = e.colecao and r.id = e.registro)
    order by e.registro, e.id desc) x;
  return jsonb_build_object('total', v_total, 'ancora', v_ancora, 'itens', v_itens, 'nomes', v_nomes);
end $$;
revoke all on function privado.sem_acento(text), public.historico_buscar(jsonb, date, date, bigint, integer, integer) from public, anon, authenticated;
grant execute on function public.historico_buscar(jsonb, date, date, bigint, integer, integer) to authenticated;
notify pgrst, 'reload schema';
commit;
