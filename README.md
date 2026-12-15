# wabot

Bot de WhatsApp para administrar grupos, sobre Baileys. Sin panel, sin base de
datos, sin plugins: solo lo necesario.

> Baileys usa la API **no oficial** de WhatsApp Web. Viola los términos de
> servicio de WhatsApp y Meta puede banear el número. Usalo con un número
> secundario, nunca con el principal.

## Requisitos

- Node 22 o superior
- Un número secundario con WhatsApp

## Instalación

```bash
npm install
cp .env.example .env   # completá OWNER_NUMBER y PAIRING_NUMBER
```

`OWNER_NUMBER` es tu número personal (el que va a poder usar comandos de dueño).
`PAIRING_NUMBER` es el número del bot, el que se vincula. Si `PAIRING_NUMBER`
queda vacío, el bot muestra un QR en la terminal.

## Vincular

```bash
npm start
```

- **Código**: la terminal imprime un código de 8 dígitos. En el teléfono del bot:
  WhatsApp → Ajustes → Dispositivos vinculados → Vincular un dispositivo →
  Vincular con número de teléfono, y escribís el código.
- **QR**: escaneá el código que aparece con el teléfono del bot.

La sesión queda en `auth/`. No la borres: si se pierde, hay que vincular de nuevo.
Después de vincular, `npm run dev` reinicia el bot solo cuando cambiás el código.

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

Para expulsar: respondé a un mensaje o mencioná a la persona con `.expulsar`.
`.borrar` funciona respondiendo al mensaje que querés borrar.

## Comandos

| Comando | Aliases | Qué hace |
| --- | --- | --- |
| `.menu` | `help`, `ayuda` | Lista de comandos |
| `.ping` | | Verifica que responda |
| `.status` | `estado` | Uptime, memoria, sesión |
| `.expulsar` | `kick`, `ban` | Saca a alguien del grupo |
| `.ascender` | `promote` | Hace admin a alguien |
| `.degradar` | `demote` | Le quita el admin |
| `.agregar` | `add` | Agrega a alguien por número |
| `.borrar` | `del`, `delete` | Borra el mensaje respondido |
| `.cerrar` | `mute` | Solo admins escriben |
| `.abrir` | `unmute` | Todos escriben |
| `.info` | `groupinfo` | Ficha del grupo |
| `.enlace` | `link`, `invite` | Enlace de invitación |
| `.nombre` | `setname` | Cambia el nombre del grupo |
| `.descripcion` | `setdesc` | Cambia la descripción |

Los comandos de grupo necesitan que quien los usa sea admin; los que modifican
el grupo necesitan además que el bot sea admin.

## Log de acciones

Todo lo relevante queda en consola y en `data/actions.log` (una línea JSON por
evento, rota a `actions.log.1` al pasar 1 MB):

```
23:21:53 INFO  [wabot] command command=expulsar user=+527445288511 chat=120363...@g.us args=@56911111111
23:21:53 INFO  [wabot] action command=expulsar user=+527445288511 chat=120363...@g.us message=Expulsados ok=1 failed=0
23:21:53 INFO  [wabot] participants action=entró chat=120363...@g.us users=+56911111111
```

Se registran: comandos ejecutados, comandos denegados (con el motivo), resultado
de acciones sobre participantes, entradas y salidas del grupo, bienvenidas,
conexión y desconexión, y errores.

## Estructura

```
src/
  index.ts        arranque, deduplicación, apagado limpio
  connection.ts   socket, reconexión con backoff, QR / código
  handler.ts      arma el contexto y aplica permisos
  router.ts       parseo del comando (puro, testeado)
  permissions.ts  dueño, admin del grupo, admin del bot
  groups.ts       cache de metadata de grupo (60 s)
  jid.ts          identidades (jid, lid, teléfono) y extracción de texto
  store.ts        configuración por grupo en JSON con escritura atómica
  participants.ts mensaje de bienvenida
  commands/       un archivo por familia de comandos
```

### Agregar un comando

Creá un archivo en `src/commands/`, exportá un objeto `Command` y sumalo al
array de `src/commands/index.ts`. Las flags (`adminOnly`, `botAdmin`,
`groupOnly`, `ownerOnly`) las aplica el handler antes de llamar a `run`.

## Configuración por grupo

`data/settings.json` guarda `welcome`, `antilink` y las advertencias por usuario.
Todavía no hay comandos para prenderlos: se edita el archivo mientras no exista
la fase de moderación.

## Pendiente

- **Moderación**: antilink, advertencias con expulsión automática, antispam
- **Alertas**: avisos al dueño cuando entra alguien, cuando se detecta un link,
  o cuando el bot pierde la conexión
- **Stickers**: imagen y video a WebP (necesita `sharp` y `ffmpeg-static`)
- **Comandos de owner**: apagar/encender el bot, modo privado

## Deploy

El proceso tiene que quedar siempre encendido: no entra en Lambda ni en un
hosting estático. Un contenedor con un volumen montado en `auth/` alcanza.
Falta decidir dónde.
