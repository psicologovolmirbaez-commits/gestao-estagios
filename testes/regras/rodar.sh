#!/usr/bin/env bash
# Compara as regras da tela com as do banco. Precisa de Postgres 16, faketime e Node 24.
set -euo pipefail
cd "$(dirname "$0")/../.."
source testes/postgres.sh
node testes/regras/iguais.js
