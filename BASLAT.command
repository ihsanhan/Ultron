#!/bin/bash
# BRUTUS V3 Mac: ilk açılış da dahil aynı komut. Kullanıcının mevcut Node.js'i varsa onu kullanır.
set -e
cd "$(dirname "$0")"
echo "BRUTUS V3 — SQL BEYİN • Mac"
echo "Mevcut Node.js ve hazır paketler kontrol ediliyor..."
# Bu ayar yalnızca kurulumun otomatik sürüm bildirimini kapatır; manuel güncelleme dosyası korunur.
export JARVIS_SURUM_KONTROLU_YOK=1
exec bash scripts/kurulum/node-hazirla.sh --baslat "$@"
