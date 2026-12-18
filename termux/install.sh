#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v pkg >/dev/null 2>&1; then
  echo "Este instalador es para Termux (Android). En una computadora usa npm install."
  exit 1
fi

echo "==> Actualizando paquetes de Termux..."
pkg update -y
pkg upgrade -y

echo "==> Instalando herramientas base..."
pkg install -y git ffmpeg python python-pip coreutils termux-tools

echo "==> Verificando Node.js 22 o superior..."
if ! command -v node >/dev/null 2>&1 || [ "$(node -p 'parseInt(process.versions.node, 10)')" -lt 22 ]; then
  pkg install -y nodejs-lts || pkg install -y nodejs
fi
echo "Node: $(node --version)"

echo "==> Verificando yt-dlp..."
if ! command -v yt-dlp >/dev/null 2>&1; then
  pkg install -y yt-dlp || pip install --upgrade yt-dlp
fi
if command -v yt-dlp >/dev/null 2>&1; then
  echo "yt-dlp: $(yt-dlp --version)"
else
  echo "Aviso: no se pudo instalar yt-dlp; las descargas no van a funcionar."
fi

echo "==> Instalando dependencias de Node..."
instalar_npm() {
  if [ "$(node -p 'process.platform')" = "android" ]; then
    echo "Detectado Android/Termux: instalando libvips y compilando sharp..."
    pkg install -y libvips pkg-config clang make python
    npm_config_build_from_source=true npm ci
  else
    npm ci
  fi
}

if ! instalar_npm; then
  echo "La instalación normal falló; reintentando con sharp compilado para Termux..."
  pkg install -y libvips pkg-config clang make python
  npm_config_build_from_source=true npm ci
fi

echo "==> Comprobando que sharp funcione..."
if ! node -e "import('sharp').then(async ({default: sharp}) => { await sharp({ create: { width: 1, height: 1, channels: 3, background: '#ffffff' } }).png().toBuffer(); })" >/dev/null 2>&1; then
  echo "sharp no funciona con el binario descargado; compilando desde fuente..."
  pkg install -y libvips pkg-config clang make python
  npm_config_build_from_source=true npm rebuild sharp
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "==> Se creó .env a partir de .env.example"
fi

echo
echo "Instalación terminada."
echo "Abre el menú con: bash termux/menu.sh"
