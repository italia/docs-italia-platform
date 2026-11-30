#!/usr/bin/env bash
# Prepara l'esempio: converte e costruisce alcuni documenti RST di AgID,
# crea il database e indicizza i pacchetti.
#
#   ./prepara.sh <cartella con i clone di AgID> [cartella di lavoro]
#
# Servono Python con Sphinx (per la conversione) e PostgreSQL con pgvector.
set -euo pipefail
cd "$(dirname "$0")"
SORGENTI="${1:?indicare la cartella con i clone dei repository di AgID}"
LAVORO="${2:-.lavoro}"
DOCUMENTI=(lg-pdnd-docs lg-io-docs lg-accessibilita-docs lg-openidconnect-spid-docs lg-documenti-informatici-docs lg-sicurezza-interoperabilita-docs)
CLI="bun ../../packages/toolkit/bin/docs-italia.ts"

bun install --silent
createdb docs_italia_rag 2>/dev/null || true

pacchetti=()
for d in "${DOCUMENTI[@]}"; do
  echo "== $d"
  $CLI convert "$SORGENTI/$d" --out "$LAVORO/$d" | tail -1
  # il controllo può trovare errori già presenti nei sorgenti: il pacchetto viene prodotto comunque
  $CLI build --bundle --dir "$LAVORO/$d" | tail -1 || true
  pacchetti+=("$LAVORO/$d/dist/bundle")
done

bun indicizza.ts "${pacchetti[@]}"
