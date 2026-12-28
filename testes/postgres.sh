# Liga um Postgres temporário com a data parada em 28/12/2026, 12h, e cria o banco "modelo" com todos os SQL do repositório.
# Os testes de tela e de regras usam "source" neste arquivo; tudo é apagado no fim.
BIN=${PGBIN:-$(ls -d /usr/lib/postgresql/16/bin 2>/dev/null || dirname "$(command -v initdb)")}
D=$(mktemp -d); mkdir "$D/s"
export PGHOST="$D/s" PGPORT=5432 PGUSER=postgres; unset PGPASSWORD
if [ "$(id -u)" = 0 ]; then chown -R postgres "$D"; chmod 755 "$D"; como() { setpriv --reuid postgres --regid "$(id -g postgres)" --clear-groups "$@"; }; else como() { "$@"; }; fi
desligar() { como "$BIN/pg_ctl" -D "$D/d" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$D"; }
trap desligar EXIT
como "$BIN/initdb" -D "$D/d" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
LIB=${LIBFAKETIME:-$(ls /usr/lib/*/faketime/libfaketime.so.1 | head -1)}
(cd / && como env TZ=UTC LD_PRELOAD="$LIB" FAKETIME='@2026-12-28 15:00:00' FAKETIME_DONT_FAKE_MONOTONIC=1 "$BIN/postgres" -D "$D/d" -c listen_addresses='' -k "$D/s" -c fsync=off -c max_connections=200 >"$D/log" 2>&1 </dev/null) &
for i in $(seq 100); do "$BIN/pg_isready" -q && break; sleep .1; done
"$BIN/pg_isready" -q || { cat "$D/log"; exit 1; }
psql -X -q -d postgres -c 'create database modelo'
for f in testes/banco/base.sql supabase/estrutura.sql supabase/[0-9][0-9]_*.sql testes/telas/dados/_completa.sql; do psql -X -q -v ON_ERROR_STOP=1 -d modelo -f "$f" >/dev/null || { echo "Falhou ao aplicar $f"; exit 1; }; done
