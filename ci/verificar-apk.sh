#!/usr/bin/env bash
# Confere um APK antes de publicar: nao pode ser debuggable, nem assinado com chave de debug,
# nem levar configuracao de Firebase embutida,
# e (se informado) tem de estar assinado com o certificado esperado.
# Uso: ci/verificar-apk.sh <arquivo.apk> [sha256-do-certificado-esperado]
# Precisa de ANDROID_HOME (ou ANDROID_SDK_ROOT) com build-tools instalado.
set -euo pipefail
APK="${1:?informe o APK}"
EXPECTED="${2:-}"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
BT="$(ls -d "$SDK"/build-tools/*/ | sort -V | tail -n 1)"
AAPT2="${BT}aapt2"; APKSIGNER="${BT}apksigner"
[ -x "$AAPT2" ] || AAPT2="${AAPT2}.exe"
[ -e "$APKSIGNER" ] || APKSIGNER="${APKSIGNER}.bat"

if "$AAPT2" dump badging "$APK" | grep -q "application-debuggable"; then
  echo "ERRO: $APK esta com android:debuggable=true" >&2; exit 1
fi
if unzip -Z1 "$APK" | grep -qE '^assets/firebase-config(\.example)?\.js$'; then
  echo "ERRO: $APK contem uma configuracao de Firebase embutida (assets/firebase-config.js)" >&2; exit 1
fi
CERTS="$("$APKSIGNER" verify --print-certs "$APK")" || { echo "ERRO: assinatura invalida em $APK" >&2; exit 1; }
if printf '%s' "$CERTS" | grep -qi "CN=Android Debug"; then
  echo "ERRO: $APK esta assinado com a chave de debug" >&2; exit 1
fi
SHA="$(printf '%s\n' "$CERTS" | sed -n 's/.*certificate SHA-256 digest: //p' | head -n 1)"
if [ -n "$EXPECTED" ] && [ "$SHA" != "$EXPECTED" ]; then
  echo "ERRO: certificado $SHA diferente do esperado $EXPECTED" >&2; exit 1
fi
echo "OK: $APK nao e debuggable e esta assinado com o certificado $SHA"
