# wabot

Bot de WhatsApp para administrar grupos, uso personal y atención de negocios,
sobre Baileys. Sin panel, sin base de datos, sin plugins: solo lo necesario.

> Baileys usa la API **no oficial** de WhatsApp Web. Viola los términos de
> servicio de WhatsApp y Meta puede banear el número. Úsalo con un número
> secundario, nunca con el principal.

## Requisitos

- Node 22 o superior
- Un número secundario con WhatsApp
- `ffmpeg` para stickers, notas de audio y conversión a MP3
- `yt-dlp` para descargar videos y audio (YouTube, TikTok, Instagram, Facebook y más)

## Instalación

```bash
npm install
cp .env.example .env   # completa OWNER_NUMBER y PAIRING_NUMBER
```

`OWNER_NUMBER` es tu número personal (el que va a poder usar comandos de dueño).
`PAIRING_NUMBER` es el número del bot, el que se vincula. Si `PAIRING_NUMBER`
queda vacío, el bot muestra un QR en la terminal.

## Personalización con `.env`

El `.env` está pensado para personas sin conocimientos técnicos: solo trae lo
útil para personalizar el bot. Si una variable queda vacía se usa su valor por
defecto; la lista con comentarios está en `.env.example`.

**Datos principales**

- `OWNER_NUMBER`: tu número personal (solo dígitos, con código de país).
- `PAIRING_NUMBER`: el número del bot que se vincula. Vacío = QR.
- `PREFIX=.,/`: prefijos aceptados para los comandos, separados por coma.
- `TZ=America/Mexico_City`: zona horaria para horarios, recordatorios y logs.

**Apariencia**

- `BOT_NAME=wabot`: nombre en el menú y en los logs.
- `BOT_EMOJI=🤖`, `MENU_GREETING=Hola`, `MENU_INTRO=`: encabezado del menú
  (`MENU_INTRO` puede tener varias líneas).
- `STICKER_PACK=wabot`, `STICKER_AUTHOR=wabot`: pack y autor por defecto de
  los stickers nuevos.

**Enfoque del bot (`ENFOQUE`)**

- `grupos` (por defecto): administración de grupos, moderación, stickers y
  utilidades. Es el bot completo y también funciona en chats privados.
- `personal`: stickers, descargas, IA, recordatorios, clima, traductor, QR y
  encuestas. Oculta administración de grupos y moderación.
- `empresa`: IA, traductor, QR, encuestas, recordatorios, clima, descargas y
  estadísticas. Oculta administración de grupos, moderación y stickers.

**Opcionales**

- `DEFAULT_CITY`: ciudad para `.clima` cuando no escribes una.
- `AI_API_KEY`: clave opcional para quitar el límite gratuito de `.ia`.
- `AI_PERSONALITY`: personalidad o instrucciones de la IA (opcional).

**Lo que no va en `.env`**

- Bienvenida, despedida, reglas, moderación, horario y advertencias son por
  grupo y se configuran dentro de cada grupo con `.bienvenida`, `.despedida`,
  `.reglas set`, `.antilink`, `.warnlimit`, etc. Se guardan en
  `data/settings.json`.
- Los límites y rutas internas (calidad de stickers, tamaño de descargas,
  rutas de `ffmpeg`/`yt-dlp`, nivel de logs, etc.) ya tienen valores fijos
  pensados para funcionar sin ajustes.

## Termux (Android)

En la rama `termux` hay scripts para instalar todo lo necesario en el
teléfono, configurar `.env` desde un menú y manejar el bot sin comandos
técnicos. La guía completa está en [`TERMUX.md`](TERMUX.md):

```bash
pkg install -y git
git clone --branch termux https://github.com/jaennova/wabot.git ~/wabot
cd ~/wabot
bash termux/menu.sh
```

## Vincular

```bash
npm start
```

- **Código**: la terminal imprime un código de 8 dígitos. En el teléfono del bot:
  WhatsApp → Ajustes → Dispositivos vinculados → Vincular un dispositivo →
  Vincular con número de teléfono, y escribes el código.
- **QR**: escanea el código que aparece con el teléfono del bot.

La sesión queda en `auth/`. No la borres: si se pierde, hay que vincular de nuevo.
Después de vincular, `npm run dev` reinicia el bot solo cuando cambias el código.

## Probar

En un grupo donde el bot sea administrador:

```
.menu
.ping
.status
.info
.cerrar
.abrir
```

Para expulsar: responde a un mensaje o menciona a la persona con `.expulsar`.
`.borrar` funciona respondiendo al mensaje que deseas borrar.

## Comandos

Cada comando tiene tres formas: español, inglés y abreviatura. Las abreviaturas
están pensadas para lo que más se usa (`.e` borrar, `.k` expulsar, `.c`/`.o`
cerrar/abrir, `.w` advertir).

| Español | Inglés | Corto | Qué hace |
| --- | --- | --- | --- |
| `.menu` | `.help` | `.h` | Lista de comandos (`.menu moderacion` filtra) |
| `.ping` | `.ping` | `.p` | Verifica que responda |
| `.estado` | `.status` | `.st` | Uptime, memoria, sesión |
| `.modo` | `.mode` | `.m` | `public`, `admin` o `private` (dueño) |
| `.expulsar` | `.kick` | `.k` | Saca a alguien del grupo |
| `.ascender` | `.promote` | `.pr` | Hace admin a alguien |
| `.degradar` | `.demote` | `.dg` | Le quita el admin |
| `.agregar` | `.add` | `.ag` | Agrega a alguien por número |
| `.borrar` | `.delete` | `.e` | Borra el mensaje respondido |
| `.cerrar` | `.mute` | `.c` | Solo admins escriben |
| `.abrir` | `.unmute` | `.o` | Todos escriben |
| `.info` | `.groupinfo` | `.i` | Ficha del grupo |
| `.enlace` | `.invite` | `.inv` | Enlace de invitación (`.enlace rotar` lo renueva) |
| `.nombre` | `.setname` | `.n` | Cambia el nombre del grupo |
| `.descripcion` | `.setdesc` | `.ds` | Cambia la descripción |
| `.bienvenida` | `.welcome` | `.b` | `on`, `off`, `set <texto>`, `reset` |
| `.despedida` | `.farewell` | `.d` | `on`, `off`, `set <texto>`, `reset` |
| `.reglas` | `.rules` | `.r` | Muestra o define (`set`) las reglas |
| `.horario` | `.schedule` | `.hr` | `23:00 08:00` cierra de noche; `off` lo quita |
| `.antilink` | `.antilink` | `.al` | Borra links y advierte |
| `.antiflood` | `.antiflood` | `.afl` | Borra y advierte por ráfagas |
| `.antibadword` | `.antibadword` | `.abw` | Borra y advierte por palabras de la lista |
| `.badword` | `.badword` | `.bw` | `add`, `del` o `list` de palabras |
| `.warn` | `.warn` | `.w` | Suma una advertencia |
| `.unwarn` | `.unwarn` | `.uw` | Quita una advertencia |
| `.warns` | `.warns` | `.ws` | Muestra las advertencias |
| `.warnlimit` | `.warnlimit` | `.wl` | Límite antes de expulsar (1-10) |
| `.anticall` | `.anticall` | `.ac` | Rechaza llamadas (dueño) |
| `.sticker` | `.sticker` | `.s` | Imagen, video o gif → sticker |
| `.stickeraudio` | `.soundsticker` | `.sa` | Video → sticker animado con su audio |
| `.take` | `.take` | `.t` | Cambia pack y autor de un sticker |
| `.toimg` | `.toimage` | `.ti` | Sticker → imagen PNG |
| `.attp` | `.attp` | `.at` | Texto → sticker animado |
| `.pack` | `.pack` | `.pk` | `save <nombre>`, `list`, `del <nombre>` o `<nombre>` |
| `.recordatorio` | `.reminder` | `.rec` | `10m texto`, `list`, `del <id>` |
| `.estadisticas` | `.stats` | `.ss` | Resumen del log de acciones |
| `.logs` | `.logs` | `.lg` | Últimas líneas del log (dueño) |
| `.qr` | `.qr` | `.q` | Genera un QR en imagen |
| `.clima` | `.weather` | `.cl` | Clima actual de una ciudad (Open-Meteo) |
| `.traducir` | `.translate` | `.tr` | Traduce texto o mensaje respondido |
| `.encuesta` | `.poll` | `.enc` | Encuesta nativa `pregunta \| op1 \| op2` |
| `.alertas` | `.alerts` | `.av` | Avisos privados al dueño `on\|off` |
| `.video` | `.video` | `.v` | Descarga un video por enlace o búsqueda (primer resultado) |
| `.audio` | `.audio` | `.a` | Descarga audio MP3 por enlace o búsqueda (primer resultado) |
| `.ia` | `.ai` | `.chat` | Pregunta a una IA (`reset` borra la memoria) |

Los comandos de grupo necesitan que quien los usa sea admin; los que modifican
el grupo necesitan además que el bot sea admin.

## Moderación

Con `antilink`, `antiflood` o `antibadword` activos, el bot intercepta los
mensajes **antes** del router:

1. Ignora al dueño y a los admins del grupo.
2. Borra el mensaje y suma una advertencia.
3. Avisa en el grupo con la mención.
4. Al llegar a `warnlimit` (3 por defecto), expulsa y reinicia las advertencias.

Si el bot no es admin no puede borrar ni expulsar: lo registra una vez en el log
y deja pasar el mensaje. El modo (`public`/`admin`/`private`) se aplica antes de
los permisos del comando.

## Bienvenida, reglas y horario

`bienvenida` y `despedida` aceptan una plantilla con `{user}`, `{grupo}` y
`{miembros}` (también `{group}` y `{members}`):

```
.bienvenida on
.bienvenida set Hola {user}, te damos la bienvenida a *{grupo}*.
.despedida on
```

El horario revisa cada 30 s y aplica el cambio una sola vez por ventana (no
repite el aviso ni pisa un cierre manual dentro de la misma franja). Usa la hora
local del servidor: revisa que la zona horaria sea la tuya (`TZ` en `.env`).

```
.horario 23:00 08:00
.horario off
```

## Stickers

- `.s` funciona respondiendo a una imagen/video/gif o mandando la imagen con
  `.s` como pie de foto. Los stickers animados necesitan `ffmpeg` instalado.
  Los videos se escalan a 512 px con bordes pares,
  se codifican con calidad alta (94) y, si superan 1 MB, primero bajan los fps
  (12 → 10 → 8 → 6) y recién después la calidad. Los videos HDR se convierten a
  SDR para que no salgan lavados.
- `.sa` (`.stickeraudio` / `.soundsticker`) toma un video propio o respondido,
  arma el sticker animado y le adjunta su audio como Ogg Opus (hasta 30 s,
  límite de WhatsApp). WhatsApp muestra el sticker con sonido en clientes
  actuales; en versiones viejas se ve el sticker sin audio. Si el video no
  tiene sonido, usa `.s`.
- `.take Pack | Autor` responde a un sticker y lo reenvía firmado. El pack y
  autor por defecto salen de `STICKER_PACK` y `STICKER_AUTHOR`.
- `.ti` convierte un sticker respondido en PNG (primer cuadro si es animado).
- `.at Hola` genera un sticker animado de 12 cuadros con `ffmpeg`.
- `.pk save favoritos` (admin, respondiendo a un sticker), `.pk favoritos`
  envía hasta 10 y `.pk del favoritos` borra el pack. Los packs se guardan en
  `data/packs/<chat>/<pack>/` y son por grupo (máximo 30 stickers por pack).

## Utilidades y alertas

- `.rec 15m sacar la ropa` programa un aviso persistente en `settings.json`;
  el scheduler lo envía cada 30 s como máximo y menciona a quien lo pidió si es
  un grupo. `.rec list` y `.rec del <id>` lo administran.
- `.ss` lee `data/actions.log` y cuenta comandos, acciones, denegados y errores.
- `.lg [n]` manda las últimas `n` entradas (10 por defecto, máx. 30) solo al dueño.
- `.q texto` usa `qrcode` para generar un PNG.
- `.cl ciudad` consulta Open-Meteo (geocoding + forecast, sin API key).
- `.tr [idioma] texto` o respondiendo a un mensaje; si no indicas idioma usa
  inglés. Usa el endpoint público de Google Translate.
- `.enc Pregunta | Opción 1 | Opción 2` manda una encuesta nativa de WhatsApp.
- `.av on|off` prende o apaga los avisos al dueño. Con alertas activas manda un
  privado cuando alguien entra o sale del grupo, cuando la moderación borra o
  expulsa, y cuando el bot se reconecta después de una caída.
- `.v <url o texto>` descarga un video con `yt-dlp` (hasta 720p y 64 MB). Si
  supera 16 MB lo manda como archivo para evitar el límite de video de
  WhatsApp. `.a <url o texto>` extrae el audio en MP3 con `ffmpeg`. Si escribes
  texto en lugar de un enlace, busca en YouTube y descarga la primera
  coincidencia, por ejemplo `.a la cumbia de los trapos`. Funciona con enlaces
  públicos de YouTube, TikTok, Instagram, Facebook y otros sitios que soporte
  `yt-dlp`; el contenido privado puede necesitar cookies.
- `.ia <pregunta>` consulta una IA usando Pollinations (sin API key). Recuerda
  los últimos mensajes del chat y `.ia reset` borra esa memoria; si respondes a
  un mensaje, lo usa como contexto. El plan gratuito permite una respuesta cada
  45 segundos: con `AI_API_KEY` en `.env` se quita el límite. La personalidad se
  puede cambiar con `AI_PERSONALITY`.

## Log de acciones

Todo lo relevante queda en consola y en `data/actions.log` (una línea JSON por
evento, rota a `actions.log.1` al pasar 1 MB):

```
23:21:53 INFO  [wabot] GRUPO=hola command=expulsar user=+527445288511 chat=120363...@g.us args=@56911111111
23:21:53 INFO  [wabot] action GRUPO=hola command=expulsar user=+527445288511 chat=120363...@g.us message="Expulsados ok=1 failed=0"
23:21:53 INFO  [wabot] participants action=entró chat=120363...@g.us users=+56911111111
```

El nombre del grupo (`GRUPO=...`) va primero y en los comandos no se repite
`command`: el campo `command=...` ya indica cuál se usó.

Se registran: comandos ejecutados, comandos denegados (con el motivo), resultado
de acciones sobre participantes, entradas y salidas del grupo, bienvenidas,
conexión y desconexión, y errores.

## Estructura

```
src/
  index.ts        arranque, deduplicación, apagado limpio
  connection.ts   socket, reconexión con backoff, QR / código
  handler.ts      arma el contexto y aplica permisos
  router.ts       parseo, búsqueda por alias y unicidad (puro)
  permissions.ts  dueño, admin del grupo, admin del bot
  moderation.ts   antilink, antiflood, antibadword
  audit.ts        log de acciones (consola + data/actions.log)
  logline.ts      formato legible de las líneas de log
  ai.ts           cliente de IA compatible con OpenAI
  downloader.ts   descargas de video/audio con yt-dlp
  identity.ts     traducción lid <-> teléfono
  groups.ts       cache de metadata de grupo (60 s)
  jid.ts          identidades y extracción de texto
  store.ts        configuración por grupo en JSON atómico
  template.ts     plantillas de bienvenida/despedida
  schedule.ts     cálculos de horario (puro)
  scheduler.ts    tarea que aplica el horario cada 30 s
  media.ts        localizar y descargar media propia o citada
  stickers.ts     crear stickers, audio, metadatos, toimg
  textsticker.ts  sticker animado de texto con ffmpeg
  packs.ts        packs de stickers por grupo en disco
  reminders.ts    duración de recordatorios y entrega de vencidos
  alerts.ts       aviso por privado al dueño
  stats.ts        resumen y formato del log de acciones
  translate.ts    traducción (Google público)
  weather.ts      clima (Open-Meteo)
  participants.ts bienvenida / despedida / alertas de grupo
  commands/       un archivo por familia de comandos
    index.ts      registro agrupado por categoría
    availability.ts qué categorías se muestran según ENFOQUE
    categories.ts fuente única de categorías para el menú
    registry.ts   validación de categoría y alias al arrancar
    downloads.ts  comandos .video y .audio
    ai.ts         comando .ia con memoria por chat
    README.md     cómo agregar, cambiar o quitar comandos
termux/
  install.sh      instala paquetes de Termux y dependencias de Node
  menu.sh         menú para configurar .env, iniciar, parar y ver logs
TERMUX.md         guía para correr el bot en Android con Termux
```

### Agregar, cambiar o quitar un comando

El registro está en `src/commands/index.ts`, agrupado por categoría. Para agregar
un comando: crea el objeto `Command` en su archivo, impórtalo y súmalo al array
de su categoría. Para quitarlo, borra esa línea. El menú y la validación de
alias se actualizan solos.

La guía completa, con ejemplo y flags de permisos, está en
[`src/commands/README.md`](src/commands/README.md). Antes de commitear:

```bash
npm run check
```

Eso corre typecheck, lint y tests (incluye el registro real de comandos).

## Configuración por grupo

`data/settings.json` guarda por grupo: `welcome`, `welcomeText`, `farewell`,
`farewellText`, `rules`, `schedule`, `antilink`, `antiflood`, `antibadword`,
`badwords`, `warnLimit` y las advertencias por usuario. En `global`: `mode`,
`anticall` y `alerts`. En `reminders`: lista de recordatorios pendientes.

## Sprints

- ~~Sprint 1: base, grupos y moderación~~ (hecho)
- ~~Sprint 2: bienvenida/despedida con plantilla, reglas, horario, rotar enlace~~ (hecho)
- ~~Sprint 3: stickers (imagen/video), take, toimg, attp, packs~~ (hecho)
- ~~Sprint 4: recordatorio, stats, logs, qr, clima, traducir, encuesta, alertas~~ (hecho)
- **Sprint 5**: IA (`.ia`, moderación semántica, transcripción), operación
  (`.reiniciar`, `.apagar`, healthcheck) y deploy

## Deploy

El proceso tiene que quedar siempre encendido: no entra en Lambda ni en un
hosting estático. Usa Docker con volúmenes para `auth/` y `data/`.

- `Dockerfile` y `docker-compose.yml`: imagen con Node 22, `ffmpeg` y `yt-dlp`.
- `DEPLOY.md`: guía paso a paso para GCP e2-micro (Always Free) con Docker,
  swap, vinculación, respaldos y alternativa con `systemd`.

Amplify no sirve porque sus funciones son efímeras y no conservan un proceso
ni un disco persistente.
