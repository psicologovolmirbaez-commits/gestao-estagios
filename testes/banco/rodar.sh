#!/usr/bin/env bash
# Testes do banco, com dados inventados. Cria do zero um banco local chamado "teste_estagios" e apaga no fim.
# Uso: testes/banco/rodar.sh   (Postgres 16; a conexão vem das variáveis PGHOST, PGUSER e PGPASSWORD)
set -euo pipefail
cd "$(dirname "$0")/../.."
B=teste_estagios
sql() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
limpar() {
  sql -d postgres -c "drop database if exists $B" 2>/dev/null
  for r in anon authenticated service_role supabase_auth_admin authenticator; do sql -d postgres -c "drop role if exists $r" 2>/dev/null; done
}
limpar; trap limpar EXIT
sql -d postgres -c "create database $B"
for f in testes/banco/base.sql supabase/estrutura.sql supabase/[0-9][0-9]_*.sql; do sql -d "$B" -f "$f" >/dev/null || { echo "Falhou ao aplicar $f"; exit 1; }; done
sql -d "$B" -f testes/banco/agenda.sql
B="$B" bash testes/banco/simultaneo.sh
