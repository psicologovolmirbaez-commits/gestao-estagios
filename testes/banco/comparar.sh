#!/usr/bin/env bash
# Escreve uma consulta para colar no editor SQL do Supabase. Ela só lê e responde "Tudo igual" ou lista o que difere do repositório.
# Uso: testes/banco/comparar.sh > comparar.sql   (Postgres 16; a conexão vem das variáveis PGHOST, PGUSER e PGPASSWORD)
# Sem Postgres no computador: a consulta também sai pronta no GitHub, em Actions > Testes > o envio mais recente > Summary.
set -euo pipefail
cd "$(dirname "$0")/../.."
B=comparar_estagios
sql() { psql -X -q -At -v ON_ERROR_STOP=1 "$@"; }
limpar() { sql -d postgres -c "drop database if exists $B" 2>/dev/null; }
limpar; trap limpar EXIT
sql -d postgres -c "create database $B"
for f in testes/banco/base.sql supabase/[0-9][0-9]_*.sql; do sql -d "$B" -f "$f" >/dev/null || { echo "Falhou ao aplicar $f" >&2; exit 1; }; done
RETRATO=$(cat testes/banco/retrato.sql)
CERTO=$(sql -d "$B" -c "select jsonb_agg(jsonb_build_array(tipo, nome, valor) order by tipo, nome) from ($RETRATO) x")
CONSULTA="-- Compara o banco no ar com o repositório${GITHUB_SHA:+ (${GITHUB_SHA:0:7})}. Só lê: não muda nada.
with repositorio as (select x->>0 tipo, x->>1 nome, x->>2 valor from jsonb_array_elements(\$certo\$$CERTO\$certo\$) x),
no_ar as (
$RETRATO
),
diferencas as (
  select tipo, nome, case when a.valor is null then 'Falta no ar' when r.valor is null then 'Sobra no ar' else 'Diferente' end situacao,
      case when r.valor !~ '^[0-9a-f]{32}\$' then coalesce(nullif(r.valor, ''), 'ninguém') end no_repositorio, case when a.valor !~ '^[0-9a-f]{32}\$' then coalesce(nullif(a.valor, ''), 'ninguém') end como_esta
    from repositorio r full join no_ar a using (tipo, nome) where a.valor is distinct from r.valor and not (tipo = 'Função que o servidor executa' and r.valor is null))
select * from diferencas union all select 'Tudo igual', (select count(*) from repositorio) || ' itens conferidos', '', '', '' where not exists (select 1 from diferencas) order by 1, 2;"
# A consulta precisa achar o que muda e só isso.
confere() { local veio; veio=$(sql -d "$B" -c "$1" -c "$CONSULTA"); [[ $veio == $2 ]] || { echo "A comparação falhou em \"$1\": $veio" >&2; exit 1; }; }
confere "select 1 where false" "Tudo igual|*"
confere "begin; grant execute on function public.copia_ultima() to anon" "Quem executa a função|copia_ultima()|Diferente|com login|sem login, com login"
confere "begin; create function public.nova() returns int language sql as 'select 1'" "Função|nova()|Sobra no ar||*"
confere "begin; alter table privado.avisos drop constraint avisos_tipo_check" "Tabela|privado.avisos|Diferente||"
confere "begin; revoke execute on function public.avisos_pegar() from service_role" "Função que o servidor executa|avisos_pegar()|Falta no ar|sim|"
echo "$CONSULTA"
