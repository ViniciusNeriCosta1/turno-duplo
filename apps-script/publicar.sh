#!/usr/bin/env bash
# Envia Code.gs e Index.html para o Apps Script e publica uma nova versão
# na implantação que o celular já usa (o link /exec não muda).
#
# Uso: ./publicar.sh "o que mudou"
set -euo pipefail
cd "$(dirname "$0")"

[ -f .clasp.json ] || { echo "Falta o .clasp.json (pasta não ligada ao projeto)."; exit 1; }
[ -s .implantacao ] || { echo "Falta o arquivo .implantacao com o ID da implantação."; exit 1; }
ID="$(tr -d '[:space:]' < .implantacao)"
MSG="${1:-atualização $(date '+%d/%m/%Y %H:%M')}"

echo "1/2 Enviando arquivos…"
clasp push --force

echo "2/2 Publicando nova versão: $MSG"
clasp deploy --deploymentId "$ID" --description "$MSG"

echo "Pronto. Recarregue o app no celular."
