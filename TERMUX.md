# wabot en Termux (Android)

Guía para correr el bot desde el teléfono con Termux, sin conocimientos
técnicos. Los scripts viven en la carpeta `termux/` de la rama `termux`.

## 1. Instalar Termux

Descarga Termux desde **F-Droid** o desde su página oficial de GitHub. La
versión de Google Play está abandonada y no sirve para este bot.

También ayuda tener desactivada la optimización de batería para Termux:
Ajustes de Android → Aplicaciones → Termux → Batería → Sin restricciones.
Así Android no cierra el bot cuando bloqueas la pantalla.

## 2. Copiar el proyecto

Opción A: clonar con git (el repo es privado; necesita tu usuario y token, o
una llave SSH configurada):

```bash
pkg install -y git
git clone --branch termux https://github.com/jaennova/wabot.git ~/wabot
cd ~/wabot
```

Si ya tienes el proyecto clonado en otra rama:

```bash
cd ~/wabot
git fetch origin
git switch termux
```

Opción B: pasar el proyecto desde la computadora. En Termux ejecuta
`termux-setup-storage`, y en la computadora copia un `.tar.gz` o `.zip` del
proyecto (sin `node_modules`, `auth`, `data` ni `.env`) a la carpeta
Descargas del teléfono. Después descomprímelo en `~/wabot`.

## 3. Abrir el menú

```bash
cd ~/wabot
bash termux/menu.sh
```

La primera vez elige la opción **1) Instalar o reparar dependencias**. Eso
instala Node.js 22 o superior, `ffmpeg`, `yt-dlp`, `python` y las librerías
necesarias. En Termux la instalación de `sharp` puede tardar varios minutos
porque se compila con `libvips`.

## 4. Configurar y vincular

En el mismo menú:

- **2) Configurar datos básicos**: escribe `OWNER_NUMBER` (tu número personal)
  y `PAIRING_NUMBER` (el número del bot). Si dejas `PAIRING_NUMBER` vacío se
  muestra un QR en los logs.
- **3) y 4)**: apariencia, stickers y enfoque (`grupos`, `personal` o
  `empresa`).
- **5)**: opcionales como ciudad por defecto y clave de IA.
- **7) Iniciar bot en primer plano** o **8) Iniciar bot en segundo plano**.
  En la primera vinculación abre **9) Ver logs** para ver el código de 8
  dígitos o el QR.
- En el teléfono del bot: WhatsApp → Ajustes → Dispositivos vinculados →
  Vincular un dispositivo. Con código elige “Vincular con número de teléfono”.

Los datos de sesión quedan en `auth/` y la configuración por grupo en
`data/`. No borres esas carpetas: si se pierde `auth/`, hay que vincular de
nuevo el número.

## Opciones del menú

```
1) Instalar o reparar dependencias
2) Configurar datos básicos (números, prefijo, zona horaria)
3) Configurar apariencia y stickers
4) Elegir enfoque (grupos / personal / empresa)
5) Configurar opcionales (ciudad e IA)
6) Ver configuración actual
7) Iniciar bot en primer plano
8) Iniciar bot en segundo plano
9) Ver logs en vivo
10) Estado del bot
11) Detener bot
12) Actualizar código y dependencias
0) Salir
```

El menú usa `termux-wake-lock` al iniciar el bot para que Android no suspenda
el proceso. Aun así, algunos teléfonos cierran procesos en segundo plano:
si notas que se detiene, usa la opción **7** en primer plano o instala
`tmux` (`pkg install tmux`) y corre el bot dentro de una sesión de tmux.

## Instalar sin el menú

```bash
bash termux/install.sh
```

Ese script actualiza Termux, instala Node.js, `ffmpeg`, `yt-dlp`, las
dependencias de Node, compila `sharp` si hace falta y crea `.env` a partir de
`.env.example` si todavía no existe.

## Actualizar

Desde el menú usa **12) Actualizar código y dependencias**, o a mano:

```bash
cd ~/wabot
git pull --ff-only
bash termux/install.sh
```

Si `yt-dlp` deja de descargar de algún sitio, actualízalo con
`pip install --upgrade yt-dlp` o `pkg upgrade yt-dlp`.

## Respaldar

Copia las carpetas `auth/` y `data/` a un lugar seguro (por ejemplo con
`tar -czf ~/storage/downloads/wabot-respaldo.tgz auth data`). Contienen la
sesión de WhatsApp y la configuración de los grupos; no las compartas.
