#!/usr/bin/env bash
# Testes do banco, com dados inventados. Cria do zero bancos locais que começam com "teste_estagios" e apaga no fim.
# Uso: testes/banco/rodar.sh   (Postgres 16; a conexão vem das variáveis PGHOST, PGUSER e PGPASSWORD)
set -euo pipefail
cd "$(dirname "$0")/../.."
B=teste_estagios
sql() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
limpar() {
  for b in "$B" "${B}_agenda" "${B}_cadastros" "${B}_novo_estagio" "${B}_telefone_cep" "${B}_historico" "${B}_limite_horas" "${B}_reabrir_estagio" "${B}_aviso_cancelamento" "${B}_apagar_dados" "${B}_nomes" "${B}_avisos" "${B}_repetir" "${B}_acesso" "${B}_downloads" "${B}_reativar" "${B}_concorrencia" "${B}_recusas"; do sql -d postgres -c "drop database if exists $b" 2>/dev/null; done
  for r in anon authenticated service_role supabase_auth_admin authenticator; do sql -d postgres -c "drop role if exists $r" 2>/dev/null || true; done
}
limpar; trap limpar EXIT
sql -d postgres -c "create database $B"
for f in testes/banco/base.sql supabase/[0-9][0-9]_*.sql; do sql -d "$B" -f "$f" >/dev/null || { echo "Falhou ao aplicar $f"; exit 1; }; done
# Cada arquivo de teste roda em uma cópia nova do banco.
for t in agenda cadastros novo_estagio telefone_cep historico limite_horas reabrir_estagio aviso_cancelamento nomes apagar_dados avisos repetir acesso downloads reativar concorrencia recusas; do
  echo "=== $t"
  sql -d postgres -c "create database ${B}_$t template $B"
  sql -d "${B}_$t" -f "testes/banco/$t.sql"
done
B="${B}_agenda" bash testes/banco/simultaneo.sh
