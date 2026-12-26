#!/usr/bin/env bash
# Oito gravações ao mesmo tempo para o mesmo horário: só uma pode ficar.
set -euo pipefail
adm='{"sub":"00000000-0000-0000-0000-000000000001","email":"adm@x.com","app_metadata":{"providers":["google"]}}'
for i in 1 2 3 4 5 6 7 8; do
  psql -X -q -d "$B" -c "select set_config('request.jwt.claims', '$adm', false)" -c "set role authenticated" \
    -c "select atendimento_salvar('junto$i', t.at('{\"data\":\"2040-06-01\"}'), null)" >/dev/null 2>&1 &
done
wait
n=$(psql -X -At -d "$B" -c "select count(*) from registros where id like 'junto%'")
[ "$n" = 1 ] && echo 'ok  oito gravações simultâneas, só uma fica' || { echo "FALHOU: $n gravações no mesmo horário"; exit 1; }
