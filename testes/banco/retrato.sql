-- O que existe no banco, uma linha para cada coisa: funções, tabelas, regras de acesso, gatilhos e permissões. Só lê.
-- O valor é um resumo do conteúdo, sem comentários, espaços nem quebras de linha. Nas permissões, é a própria lista.
select 'Função' tipo, p.oid::regprocedure::text nome, md5(regexp_replace(regexp_replace(pg_get_functiondef(p.oid), '--[^\n]*', '', 'g'), '\s', '', 'g')) valor
  from pg_proc p where p.pronamespace in (select oid from pg_namespace where nspname in ('public','privado')) and p.prokind = 'f'
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') and p.proname <> 'rls_auto_enable' -- esta é do próprio Supabase
union all
select 'Quem executa a função', p.oid::regprocedure::text, concat_ws(', ', case when has_function_privilege('anon', p.oid, 'execute') then 'sem login' end, case when has_function_privilege('authenticated', p.oid, 'execute') then 'com login' end)
  from pg_proc p where p.pronamespace in (select oid from pg_namespace where nspname in ('public','privado')) and p.prokind = 'f'
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') and p.proname <> 'rls_auto_enable'
union all
-- O Supabase já deixa o servidor executar tudo: só interessa o que falta.
select 'Função que o servidor executa', p.oid::regprocedure::text, 'sim'
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and has_function_privilege('service_role', p.oid, 'execute')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
union all
select 'Tabela', c.oid::regclass::text, md5(concat(c.relkind, c.relrowsecurity,
    (select string_agg(concat_ws(' ', a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attidentity, pg_get_expr(d.adbin, d.adrelid)), ',' order by a.attname)
      from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped),
    (select string_agg(pg_get_constraintdef(k.oid), ',' order by pg_get_constraintdef(k.oid)) from pg_constraint k where k.conrelid = c.oid and k.contype <> 'n'),
    (select string_agg(pg_get_indexdef(i.indexrelid), ',' order by pg_get_indexdef(i.indexrelid)) from pg_index i where i.indrelid = c.oid),
    (select string_agg(concat(pg_get_triggerdef(g.oid), g.tgenabled), ',' order by g.tgname) from pg_trigger g where g.tgrelid = c.oid and not g.tgisinternal),
    case when c.relkind = 'v' then regexp_replace(pg_get_viewdef(c.oid), '\s', '', 'g') end))
  from pg_class c where c.relnamespace in (select oid from pg_namespace where nspname in ('public','privado')) and c.relkind in ('r','v','m','p')
union all
select 'Permissão na tabela', c.oid::regclass::text || case r.r when 'anon' then ', sem login' else ', com login' end,
    concat_ws(', ', case when has_table_privilege(r.r, c.oid, 'select') then 'ler' else (select 'ler só ' || string_agg(a.attname, ' ' order by a.attname) from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and has_column_privilege(r.r, c.oid, a.attnum, 'select')) end,
      case when has_table_privilege(r.r, c.oid, 'insert') or has_any_column_privilege(r.r, c.oid, 'insert') then 'incluir' end,
      case when has_table_privilege(r.r, c.oid, 'update') or has_any_column_privilege(r.r, c.oid, 'update') then 'alterar' end,
      case when has_table_privilege(r.r, c.oid, 'delete') then 'excluir' end, case when has_table_privilege(r.r, c.oid, 'truncate') then 'esvaziar' end)
  from pg_class c cross join (values ('anon'), ('authenticated')) r(r) where c.relnamespace in (select oid from pg_namespace where nspname in ('public','privado')) and c.relkind in ('r','v','m','p')
union all
select 'Regra de acesso', concat(schemaname, '.', tablename, ': ', policyname), md5(concat_ws('|', permissive, roles, cmd, qual, with_check)) from pg_policies where schemaname in ('public','privado','storage')
