#!/usr/bin/env bash
# Testes de tela: o site no navegador, com o Postgres de verdade e dados inventados. Nada sai desta máquina.
# Uso: testes/telas/rodar.sh [nomes...]   Sem nomes, roda todos. SITE aponta para outra pasta do site; FOTOS guarda as imagens; JUNTOS diz quantos rodam ao mesmo tempo; MOTOR troca o Chromium por "firefox" ou "webkit", o motor do Safari.
# Precisa de Postgres 16, faketime e "npm ci" na pasta testes.
set -euo pipefail
cd "$(dirname "$0")/../.."
source testes/postgres.sh
if [ $# -gt 0 ]; then T=("$@"); else
  T=(); for f in testes/telas/*.js; do n=$(basename "$f" .js); case $n in apoio|cliente|servidor-local|script-google) ;; *) T+=("$n"); if grep -q "import.*celular" "$f"; then T+=("$n:celular"); fi ;; esac; done
fi
L=$(mktemp -d); export L
um() { local a=$SECONDS; node "testes/telas/${1%%:*}.js" $([[ $1 == *:* ]] && echo "${1#*:}") >"$L/$1" 2>&1; r=$?; if [ $r = 0 ]; then echo "ok      $1: $(tail -1 "$L/$1"), $((SECONDS-a)) s"; else echo "FALHOU  $1"; grep -v '^ok' "$L/$1" | sed 's/^/        /' | head -${LINHAS:-12} | cut -c1-600; fi; return $r; }
export -f um
printf '%s\n' "${T[@]}" | xargs -P "${JUNTOS:-4}" -I{} bash -c 'um {}' || { echo "Há testes de tela com falha."; exit 1; }
