#!/bin/sh
# Validaciones de saneamiento del monorepo (Fase 0). Sin dependencias.
set -eu
cd "$(dirname "$0")/.."

fail=0

# 1) Nada de secretos/dumps/claves trackeados.
#    Permitidos: .env.example, .env.railway.example, .env.test
tracked=$(git ls-files)
bad=$(printf '%s\n' "$tracked" | grep -E '(^|/)\.env($|\.)|\.sql$|\.jks$|\.keystore$|(^|/)keystore\.properties$' \
  | grep -vE '(^|/)\.env\.(example|railway\.example|test)$' || true)
if [ -n "$bad" ]; then
  echo "ERROR: archivos prohibidos trackeados:" >&2
  printf '%s\n' "$bad" >&2
  fail=1
fi

# 2) _legacy_backup no debe estar trackeado (copia local ignorada).
if printf '%s\n' "$tracked" | grep -q '^_legacy_backup/'; then
  echo "ERROR: _legacy_backup/ sigue trackeado" >&2
  fail=1
fi

# 3) Prefijos de timestamp de migraciones únicos.
dups=$(ls api/database/migrations | sed 's/_.*//' | sort | uniq -d)
if [ -n "$dups" ]; then
  echo "ERROR: prefijos de migración duplicados: $dups" >&2
  fail=1
fi

# 4) Workspaces reales únicamente (api, web); sin mobile/integrator.
if grep -Eq '"(mobile|integrator)"' package.json; then
  echo "ERROR: package.json raíz referencia workspaces inexistentes" >&2
  fail=1
fi
for ws in api web; do
  if [ ! -f "$ws/package.json" ]; then
    echo "ERROR: falta $ws/package.json" >&2
    fail=1
  fi
done

if [ "$fail" -ne 0 ]; then
  exit 1
fi
echo "check-repo: OK (sin secretos trackeados, migraciones sin duplicados, workspaces api+web)"
